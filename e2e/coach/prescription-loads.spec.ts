import { readFile } from 'node:fs/promises'

import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { coachIdFromRoute, LEA_ID, mockCoachPortfolio } from '../helpers/coach-activity-portfolio'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()
export const PRESCRIPTION_ID = '00000000-0000-4000-8000-0000000c1a01'
const LINE_ID = '00000000-0000-4000-8000-0000000c1b01'
const EXERCISE_ID = '00000000-0000-4000-8000-0000000c1c01'

type SetInput = Record<string, unknown>

export async function mockPrescription(page: Page) {
  const saved: SetInput[][] = []
  let sets: SetInput[] = [
    { id: 's0', set_index: 0, weight_kg: 60, reps: 10, rest_seconds: 120, set_type: 'normal', target_rpe: null },
    { id: 's1', set_index: 1, weight_kg: 60, reps: 10, rest_seconds: 120, set_type: 'normal', target_rpe: null },
  ]
  const exercise = {
    id: EXERCISE_ID,
    name: 'Développé E2E',
    name_fr: 'Développé E2E',
    muscle_group: 'chest',
    secondary_muscle_groups: [],
    equipment: 'barbell',
    tracking_mode: 'weight_reps',
    demo_file_id: null,
    demo_poster_file_id: null,
  }
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: { objects?: SetInput[] } } | null
    const query = body?.query ?? ''
    if (query.includes('query GetCoachPrescription')) {
      const coachId = coachIdFromRoute(route)
      await route.fulfill({
        json: {
          data: {
            coach_prescriptions_by_pk: {
              id: PRESCRIPTION_ID,
              coach_id: coachId,
              athlete_id: LEA_ID,
              workout_template_id: null,
              program_day_id: null,
              title: 'Push E2E',
              starts_on: null,
              duration_weeks: null,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              coach: { id: coachId, display_name: 'Coach E2E' },
              athlete: { id: LEA_ID, display_name: 'Léa Martin' },
              coach_prescription_exercises: [
                {
                  id: LINE_ID,
                  sort_order: 0,
                  exercise_id: EXERCISE_ID,
                  template_exercise_id: null,
                  coach_comment: null,
                  illustration_file_id: null,
                  illustration_source: null,
                  equipment: 'barbell',
                  tracking_mode: 'weight_reps',
                  exercise,
                  coach_prescription_sets: sets,
                },
              ],
            },
          },
        },
      })
      return
    }
    if (query.includes('query ListAthleteLastLoads')) {
      await route.fulfill({
        json: {
          data: {
            workout_exercises: [
              {
                id: 'we',
                exercise_id: EXERCISE_ID,
                equipment: 'barbell',
                exercise: { id: EXERCISE_ID, equipment: 'barbell' },
                workout: { id: 'w', started_at: '2026-12-21T18:00:00.000Z' },
                sets: Array.from({ length: 3 }, () => ({
                  set_type: 'normal',
                  weight_kg: 80,
                  reps: 8,
                  duration_seconds: null,
                })),
              },
            ],
          },
        },
      })
      return
    }
    if (query.includes('mutation ReplaceCoachPrescriptionSets')) {
      const objects = body?.variables?.objects ?? []
      saved.push(objects)
      sets = objects.map((item, index) => ({ ...item, id: `n${index}` }))
      await route.fulfill({
        json: {
          data: {
            delete_coach_prescription_sets: { affected_rows: 2 },
            insert_coach_prescription_sets: { affected_rows: objects.length },
          },
        },
      })
      return
    }
    await route.fallback()
  })
  return saved
}

/** Prescription : le coach règle charges, répétitions et RPE, à partir des dernières charges du client. */
test.describe('prescription — charges et répétitions', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  // Garde-fou du build : des moteurs react-pdf inutiles en sont retirés (vite.config.ts).
  test('exporte la séance en PDF', async ({ page }) => {
    await mockCoachPortfolio(page)
    await mockPrescription(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.goto(`/coach/prescriptions/${PRESCRIPTION_ID}`)
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exporter PDF' }).click()
    const download = await downloading
    expect(download.suggestedFilename()).toMatch(/\.pdf$/)
    const file = await readFile(await download.path())
    expect(file.subarray(0, 5).toString('latin1')).toBe('%PDF-')
    expect(file.toString('latin1')).toMatch(/\/Type \/Page\b/)
    await expect(page.getByText('Export PDF impossible.')).toHaveCount(0)
  })

  test('reprend les dernières charges, ajuste une série et enregistre', async ({ page }) => {
    await mockCoachPortfolio(page)
    const saved = await mockPrescription(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto(`/coach/prescriptions/${PRESCRIPTION_ID}`)

    const last = page.getByTestId('last-loads')
    await expect(last).toContainText('3 × 80 kg × 8', { timeout: 30_000 })
    const save = page.getByRole('button', { name: 'Enregistrer les séries' })
    await expect(save).toHaveCount(0)

    await last.getByRole('button', { name: /reprendre ces charges/ }).click()
    await expect(page.getByTestId('planned-loads-set')).toHaveCount(3)
    await page.getByLabel('Exercice 1, Série 3 : charge').fill('82,5')
    await page.getByLabel('Exercice 1, Série 3 : répétitions').fill('6')
    await page.getByLabel('Exercice 1, Série 3 : RPE cible').fill('8,5')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)

    // Quitter sans enregistrer demande confirmation.
    await page.getByRole('link', { name: 'Clients', exact: true }).filter({ visible: true }).first().click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Rester' }).click()

    await save.click()
    await expect(page.getByText('Séries enregistrées')).toBeVisible()
    await expect(save).toHaveCount(0)
    expect(saved).toHaveLength(1)
    expect(saved[0]!.map((set) => [set.set_index, set.weight_kg, set.reps, set.target_rpe, set.rest_seconds])).toEqual([
      [0, 80, 8, null, 120],
      [1, 80, 8, null, 120],
      [2, 82.5, 6, 8.5, 120],
    ])
    await expect(page.getByLabel('Exercice 1, Série 3 : charge')).toHaveValue('82,5')
  })
})
