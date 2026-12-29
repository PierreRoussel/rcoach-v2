import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { TOKEN, eveningIn, mockGroupClasses, session, startedAgo } from '../helpers/group-classes'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'
import type { GroupClassWorkout, PreviousVisit } from '../../src/lib/group-class/types'

const account = readLocalTestAccount()
const WORKOUT_ID = '00000000-0000-4000-8000-0000000c0a01'
const start = startedAgo(26 * 60)
const visitStart = new Date(start.getTime() - 7 * 86_400_000)

const curve = (peak: number) =>
  Array.from({ length: 60 }, (_, minute) => Math.round(peak - 40 * Math.abs(minute - 32) ** 1.4 / 32 ** 1.4))

test.use({ timezoneId: 'Europe/Paris', locale: 'fr-FR' })

/** Séance ajoutée par l'appel : titre et horaires, aucune série. */
async function mockWorkout(page: Page, heart: { avg: number; max: number } | null) {
  const updates: Array<Record<string, unknown>> = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const end = new Date(start.getTime() + 3_600_000).toISOString()
    if (/query GetWorkoutById/.test(query)) {
      await route.fulfill({
        json: {
          data: {
            workouts_by_pk: {
              id: WORKOUT_ID,
              title: 'Cardio chorégraphié',
              started_at: start.toISOString(),
              ended_at: end,
              notes: null,
              share_token: null,
              workout_template_id: null,
              adjustment: null,
              workout_exercises: [],
            },
          },
        },
      })
    } else if (/query GetWorkoutRecapExtras/.test(query)) {
      await route.fulfill({
        json: {
          data: {
            workouts_by_pk: {
              id: WORKOUT_ID,
              session_mode: 'circuit',
              workout_exercises: [],
              heart_rate: heart
                ? {
                    per_minute: curve(heart.max),
                    zone_minutes: [],
                    avg_bpm: heart.avg,
                    max_bpm: heart.max,
                    reference_max_bpm: 190,
                  }
                : null,
            },
          },
        },
      })
    } else if (/mutation (SaveWorkoutFeedback|UpdateWorkoutTimes)/.test(query)) {
      updates.push(body?.variables ?? {})
      await route.fulfill({ json: { data: {} } })
    } else {
      await route.fallback()
    }
  })
  return updates
}

function visit(weeksAgo: number, avg: number, overrides: Partial<PreviousVisit> = {}): PreviousVisit {
  return {
    workout_id: `visite-${weeksAgo}`,
    started_at: new Date(start.getTime() - weeksAgo * 7 * 86_400_000).toISOString(),
    avg_bpm: avg,
    max_bpm: 181,
    per_minute: curve(181),
    reference_max_bpm: 190,
    perceived_effort: 7,
    ...overrides,
  }
}

function context(previous: PreviousVisit[]): GroupClassWorkout {
  const base = session(1, start)
  return {
    linked: true,
    session_id: base.id,
    auto: true,
    title: 'Cardio chorégraphié',
    coach_name: 'Léa',
    starts_at: base.starts_at,
    ends_at: base.ends_at,
    time_zone: base.time_zone,
    content_snapshot: null,
    perceived_effort: null,
    visit_count: previous.length + 1,
    previous,
    last_visit_at: previous[0]?.started_at ?? null,
    next: { ...session(2, eveningIn(6)), share_token: TOKEN },
  }
}

test.describe('récap d’un cours', () => {
  test.skip(!account, 'Pas de compte de test')

  test('compare le cœur à la dernière venue, note le ressenti et ajuste les horaires', async ({ page }) => {
    const updates = await mockWorkout(page, { avg: 148, max: 176 })
    const calls = await mockGroupClasses(page, {
      get_group_class_workout: () => context([visit(1, 154), visit(2, 151)]),
      detach_group_class_workout: () => ({ ok: true }),
    })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/workouts/${WORKOUT_ID}`)
    await page.getByRole('link', { name: 'Voir mon récap' }).click()

    const recap = page.getByTestId('class-recap-screen')
    const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })
      .format(visitStart)
      .replace(/^1 /, '1er ')
    await expect(recap.getByTestId('class-recap-heart')).toContainText('148 bpm de moyenne')
    await expect(recap.getByTestId('class-recap-heart')).toContainText(`6 de moins que le ${day}`)
    await expect(recap.getByRole('img', { name: /cette fois et le/ })).toBeVisible()
    await expect(recap.getByTestId('class-recap-trend')).toContainText('Tes 3 dernières venues')
    await expect(recap.getByText(/tonnage/i)).toHaveCount(0)
    await expect.poll(() => calls.some((call) => call.name === 'set_group_class_booking_options')).toBe(true)
    await expectNoAxeViolations(page)

    await recap.getByRole('button', { name: '7 sur 10' }).click()
    await expect(recap.getByText(/Même ressenti, cœur plus bas/)).toBeVisible()
    await expect.poll(() => updates[0]).toEqual({ workoutId: WORKOUT_ID, perceivedEffort: 7 })

    await expect(recap.getByRole('link', { name: 'Réserver la suivante' })).toHaveAttribute('href', /\/cours\/.*seance=/)

    await recap.getByRole('button', { name: 'Ajuster les horaires' }).click()
    const sheet = page.getByRole('dialog', { name: 'Ajuster les horaires' })
    const end = sheet.getByLabel('Fin')
    const later = new Date(start.getTime() + 75 * 60_000)
    await end.fill(new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(later))
    await sheet.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(sheet).toHaveCount(0)
    expect(updates[1]).toMatchObject({ id: WORKOUT_ID, endedAt: later.toISOString() })

    await recap.getByRole('button', { name: 'Détacher du cours' }).click()
    await page.getByRole('button', { name: 'Détacher', exact: true }).click()
    await expect(recap).toHaveCount(0)
  })

  test('sans montre : séance faite, aucune tuile vide ni zéro', async ({ page }) => {
    await mockWorkout(page, null)
    await mockGroupClasses(page, { get_group_class_workout: () => context([]) })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/workouts/${WORKOUT_ID}?recap=1`)
    const recap = page.getByTestId('class-recap-screen')
    await expect(recap.getByText('Séance faite')).toBeVisible()
    await expect(recap.getByText('Cours avec Léa')).toBeVisible()
    await expect(recap.getByTestId('class-recap-heart')).toHaveCount(0)
    await expect(recap.getByText(/bpm/)).toHaveCount(0)
    // Health Connect n'existe que sur Android.
    await expect(recap.getByText('Ajouter mon cardio')).toHaveCount(0)
    await expect(recap.getByRole('group', { name: 'Ton ressenti' })).toBeVisible()
  })

  test('première venue avec montre : pas d’écart inventé', async ({ page }) => {
    await mockWorkout(page, { avg: 148, max: 176 })
    await mockGroupClasses(page, { get_group_class_workout: () => context([]) })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/workouts/${WORKOUT_ID}?recap=1`)
    const heart = page.getByTestId('class-recap-heart')
    await expect(heart).toContainText('Première venue à ce cours')
    await expect(heart).not.toContainText(/de moins|de plus/)
  })
})
