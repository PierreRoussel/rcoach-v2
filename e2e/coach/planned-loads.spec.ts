import { expect, test, type Page } from '@playwright/test'

import {
  loginWithLocalAccount,
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
  readLocalTestAccount,
} from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()
const coachAccount = readLocalCoachTestAccount()

const TEMPLATE_ID = 'aaaaaaaa-0000-4000-8000-000000000001'
const SESSION_ID = 'aaaaaaaa-0000-4000-8000-000000000002'
const EXERCISE_ID = 'aaaaaaaa-0000-4000-8000-000000000003'

const template = {
  id: TEMPLATE_ID,
  name: 'Push E2E',
  folder_name: null,
  scope: 'coach',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  default_rest_seconds: 90,
  share_token: null,
  session_mode: 'circuit',
  emom_interval_seconds: null,
  emom_total_minutes: null,
  workout_template_exercises: [
    {
      id: 'aaaaaaaa-0000-4000-8000-000000000004',
      sort_order: 0,
      exercise_id: EXERCISE_ID,
      superset_id: null,
      default_rest_seconds: 90,
      target_reps: null,
      target_weight_kg: null,
      emom_group_id: null,
      equipment: 'barbell',
      tracking_mode: 'weighted',
      notes: null,
      exercise: {
        id: EXERCISE_ID,
        name: 'Développé E2E',
        name_fr: 'Développé E2E',
        muscle_group: 'chest',
        secondary_muscle_groups: [],
        equipment: 'barbell',
        tracking_mode: 'weighted',
      },
      workout_template_sets: [0, 1, 2].map((set_index) => ({
        set_index,
        weight_kg: 70,
        reps: 10,
        rest_seconds: 90,
        set_type: 'normal',
        duration_seconds: null,
        target_rpe: null,
        reps_max: null,
        tempo: null,
        target_percent_1rm: null,
        is_amrap: false,
        distance_m: null,
      })),
    },
  ],
}

type Handler = (variables: Record<string, unknown>, query: string) => Record<string, unknown>

/** Réponses simulées par nom d'opération ; aucune mutation n'atteint le vrai backend. */
async function mockOperations(page: Page, handlers: Record<string, Handler>) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const name = query.match(/(?:query|mutation)\s+(\w+)/)?.[1] ?? ''
    const handler = handlers[name]
    if (handler) {
      await route.fulfill({ json: { data: handler(body?.variables ?? {}, query) } })
    } else if (/^\s*mutation\b/.test(query)) {
      await route.fulfill({ json: { data: {} } })
    } else {
      await route.fallback()
    }
  })
}

/** « 5 × 8 à 60 kg » dans la fenêtre des charges. */
async function fillFiveByEight(page: Page) {
  await page.getByLabel('Exercice 1 : nombre de séries').fill('5')
  await page.getByLabel('Exercice 1 : répétitions pour toutes les séries').fill('8')
  await page.getByLabel('Exercice 1 : charge pour toutes les séries').fill('60')
  await page.getByRole('button', { name: 'Appliquer' }).click()
  await expect(page.getByTestId('planned-loads-set')).toHaveCount(5)
  await expect(page.getByLabel('Exercice 1, Série 5 : charge')).toHaveValue('60')
}

test.describe('charges prévues par date', () => {
  test('athlète : fixe 5×8 à 60 kg aujourd’hui, les retrouve au démarrage', async ({ page }) => {
    test.skip(!account, 'Pas de compte de test')
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    let plannedLoads: Record<string, unknown> = {}
    const list: Handler = () => ({
      scheduled_sessions: [
        {
          id: SESSION_ID,
          title: 'Push E2E',
          workout_template_id: TEMPLATE_ID,
          workout_template_id_b: null,
          recurrence_type: 'weekly',
          weekdays: [1, 2, 3, 4, 5, 6, 7],
          scheduled_date: null,
          time_local: null,
          start_date: today,
          end_date: null,
          is_active: true,
          planned_loads: plannedLoads,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
          workout_template: { id: TEMPLATE_ID, name: 'Push E2E' },
          workout_template_b: null,
        },
      ],
    })
    const handlers: Record<string, Handler> = {
      ListMyScheduledSessions: list,
      ListAllMyScheduledSessions: list,
      GetWorkoutTemplate: () => ({ workout_templates_by_pk: template }),
      SetScheduledSessionPlannedLoads: (variables) => {
        plannedLoads = { ...plannedLoads, ...(variables.loads as Record<string, unknown>) }
        return { update_scheduled_sessions_by_pk: { id: SESSION_ID } }
      },
    }
    await mockOperations(page, handlers)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/planning')
    await dismissAccountDialogs(page)
    await expect(page.getByText('Chargement du calendrier…')).toHaveCount(0)
    await page.locator(`[data-day="${today}"] button, button[data-day="${today}"]`).first().click()

    await page.getByRole('button', { name: 'Prévoir les charges' }).click()
    await expect(page.getByRole('heading', { name: /^Charges du / })).toBeVisible()
    await expect(page.getByLabel('Exercice 1, Série 1 : charge')).toHaveValue('70')
    await fillFiveByEight(page)
    if (process.env.PLANNED_LOADS_SHOTS) {
      await page.screenshot({ path: `${process.env.PLANNED_LOADS_SHOTS}/athlete-${test.info().project.name}.png` })
    }
    await page.getByRole('button', { name: 'Enregistrer pour cette date' }).click()

    await expect(page.getByTestId('planned-loads-summary')).toHaveText('Développé E2E : 5 × 60 kg × 8')
    expect(Object.keys(plannedLoads)).toEqual([today])
    if (process.env.PLANNED_LOADS_SHOTS) {
      await page.getByTestId('planned-loads-summary').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${process.env.PLANNED_LOADS_SHOTS}/planning-${test.info().project.name}.png` })
    }

    await page.getByRole('button', { name: 'Go', exact: true }).click()
    await page.waitForURL(/\/app\/workout\/active/)
    await expect(page.getByText('Prévu 5 × 60 kg × 8').first()).toBeVisible()
  })

  test('coach : adapte une séance posée, le programme publié porte ces charges', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach')
    let published: Record<string, unknown> | null = null
    await mockOperations(page, {
      ListMyWorkoutTemplates: () => ({ workout_templates: [template] }),
      GetWorkoutTemplate: () => ({ workout_templates_by_pk: template }),
      InsertProgram: (variables) => {
        published = variables
        return { insert_programs_one: { id: SESSION_ID, name: 'Bloc E2E' } }
      },
      InsertProgramSessions: (variables) => {
        published = { ...published, sessions: variables }
        return { insert_program_sessions: { affected_rows: 1 } }
      },
    })
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)

    if ((page.viewportSize()?.width ?? 1280) < 1024) {
      await page.getByRole('button', { name: 'Ajouter une séance' }).click()
    }
    await page.getByRole('button', { name: /Ajouter .*Push E2E/ }).click()
    await page.getByRole('button', { name: 'Adapter cette séance' }).click()
    await expect(page.getByRole('heading', { name: /^Séance du / })).toBeVisible()
    await fillFiveByEight(page)
    if (process.env.PLANNED_LOADS_SHOTS) {
      await page.screenshot({ path: `${process.env.PLANNED_LOADS_SHOTS}/coach-${test.info().project.name}.png` })
    }
    await page.getByRole('button', { name: 'Enregistrer pour cette date' }).click()
    await expect(page.getByText(/Charges adaptées/)).toBeVisible()
    if (process.env.PLANNED_LOADS_SHOTS) {
      await page.screenshot({ path: `${process.env.PLANNED_LOADS_SHOTS}/coach-jour-${test.info().project.name}.png` })
    }

    await page.getByLabel('Nom', { exact: true }).fill('Bloc E2E')
    await page.getByRole('button', { name: 'Publier le programme' }).click()
    await expect.poll(() => JSON.stringify(published)).toContain('"adjusted":true')
    expect(JSON.stringify(published).match(/"weightKg":60/g)).toHaveLength(5)
  })
})
