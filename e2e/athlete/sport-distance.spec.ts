import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Suivi des sports de distance : la séance envoyée est capturée puis relue telle quelle, comme le
 * ferait la base. Rien n'est écrit sur le compte de test.
 */
const account = readLocalTestAccount()
const WORKOUT_ID = '00000000-0000-4000-8000-0000000d0001'

type Inserted = {
  title: string
  started_at: string
  ended_at: string
  activity: { data: { distance_m: number | null; details: Record<string, unknown> } & Record<string, unknown> }
  feedback?: { data: { perceived_effort: number } }
}

async function mockBackend(page: Page, previous: unknown[] = []) {
  const inserted: Inserted[] = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const saved = inserted.at(-1)
    if (/query ProbeWorkoutActivities/.test(query)) {
      return route.fulfill({ json: { data: { workout_activities: [] } } })
    }
    if (/query ListPreviousActivities/.test(query)) {
      return route.fulfill({ json: { data: { workout_activities: previous } } })
    }
    if (/query ListWorkoutActivities/.test(query)) {
      const ids = (body?.variables?.workoutIds ?? []) as string[]
      const row = saved && {
        workout_id: WORKOUT_ID,
        ...saved.activity.data,
        workout: { started_at: saved.started_at, feedback: saved.feedback?.data ?? null },
      }
      return route.fulfill({ json: { data: { workout_activities: row && ids.includes(WORKOUT_ID) ? [row] : [] } } })
    }
    if (query.includes('InsertWorkout(')) {
      inserted.push(body?.variables?.object as Inserted)
      return route.fulfill({ json: { data: { insert_workouts_one: { id: WORKOUT_ID } } } })
    }
    if (saved && /query GetWorkoutById/.test(query)) {
      const workout = {
        id: WORKOUT_ID,
        title: saved.title,
        started_at: saved.started_at,
        ended_at: saved.ended_at,
        notes: null,
        share_token: null,
        workout_template_id: null,
        adjustment: null,
        workout_exercises: [],
      }
      return route.fulfill({ json: { data: { workouts_by_pk: workout } } })
    }
    return route.fallback()
  })
  return inserted
}

async function openSetup(page: Page, sport: string) {
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  await page.goto('/app/sport')
  await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill(sport)
  await page.getByRole('button', { name: sport, exact: true }).click()
  const setup = page.getByTestId('activity-setup')
  await expect(setup.getByRole('heading', { name: sport })).toBeVisible()
  await expect(setup.getByRole('button', { name: 'Libre' })).toBeVisible()
  return setup
}

/** Ni débordement horizontal, ni défaut d'accessibilité. */
async function expectSound(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await expectNoAxeViolations(page)
}

/** Pendant l'effort, tout tient dans l'écran. */
async function expectFits(page: Page) {
  const live = page.getByTestId('activity-live')
  await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
  await expect(live.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
  await expectSound(page)
}

async function save(page: Page) {
  await page.getByTestId('activity-live').getByRole('button', { name: 'Terminer' }).click()
  await expect(page.getByLabel(/Distance/)).toBeVisible()
}

for (const theme of ['dark', 'light'] as const) {
  test.describe(`suivi distance (${theme})`, () => {
    test.skip(!account, 'Pas de compte de test')
    test.use({ viewport: { width: 360, height: 640 } })
    test.beforeEach(({ page }) =>
      page.addInitScript((mode) => localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: mode })), theme),
    )

    test('course : les tours donnent distance, allure, meilleurs temps et comparaison', async ({ page }) => {
      test.setTimeout(120_000)
      const inserted = await mockBackend(page, [
        {
          workout_id: '00000000-0000-4000-8000-0000000d0002',
          sport_key: 'running',
          sport_label: 'Course',
          format: 'distance',
          entry: 'live',
          moving_seconds: 340,
          distance_m: 1_600,
          details: { v: 1, laps: [85, 85, 85, 85] },
          workout: { started_at: '2026-01-10T10:00:00Z', feedback: null },
        },
      ])
      const setup = await openSetup(page, 'Course')
      await expect(setup.getByRole('button', { name: '1 km' })).toHaveAttribute('aria-pressed', 'true')
      await setup.getByRole('button', { name: '400 m' }).click()
      await expectSound(page)
      await page.clock.install()
      await setup.getByRole('button', { name: 'Démarrer' }).click()

      const live = page.getByTestId('activity-live')
      await expect(live.getByText('Touche « Tour » à chaque passage : il vaut 400 m.')).toBeVisible()
      // Peu de minutes en tout : au-delà, le jeton de connexion expirerait avec cette horloge.
      for (const seconds of [80, 75, 70, 65]) {
        await page.clock.fastForward(seconds * 1_000)
        await live.getByRole('button', { name: 'Tour', exact: true }).click()
      }
      await expect(live.getByText('kilomètres')).toBeVisible()
      await expect(live.getByText(/Tour 4 en 1:0\d, le plus rapide/)).toBeVisible()
      await expectFits(page)
      await page.clock.fastForward(5_000)
      // Un double appui ne compte qu'un tour.
      await live.getByRole('button', { name: 'Tour', exact: true }).dblclick()
      await expect(live.getByText(/Tour 5 en/)).toBeVisible()
      await live.getByRole('button', { name: 'Annuler le tour' }).click()
      await expect(live.getByText(/Tour 4 en/)).toBeVisible()

      await save(page)
      await expect(page.getByLabel(/Distance/)).toHaveValue('1,6')
      await expect(page.getByText(/Tes tours donnent 1,6 km\. En moyenne : 3:\d\d \/km\./)).toBeVisible()
      await expectSound(page)
      await page.getByRole('button', { name: 'Enregistrer' }).click()

      const detail = page.getByTestId('activity-detail')
      await expect(detail.getByRole('heading', { name: 'Tes tours de 400 m' })).toBeVisible()
      await expect(detail.getByText(/Seconde moitié plus rapide de 2\d s au km/)).toBeVisible()
      await expect(detail.getByRole('heading', { name: /s au km plus vite/ })).toBeVisible()
      await expectSound(page)
      expect(inserted[0]!.activity.data).toMatchObject({ distance_m: 1_600, details: { v: 2, lapM: 400 } })
      expect(inserted[0]!.activity.data.details.laps).toHaveLength(4)
    })

    test('fractionné : étapes enchaînées, reprise après rechargement, temps enregistrés', async ({ page }) => {
      test.setTimeout(120_000)
      const inserted = await mockBackend(page)
      const setup = await openSetup(page, 'Course')
      await setup.getByRole('button', { name: 'Fractionné' }).click()
      await expect(setup.getByText('6 × 400 m, récup 1:30')).toBeVisible()
      for (let minute = 0; minute < 9; minute += 1) {
        await setup.getByRole('button', { name: 'Échauffement, moins' }).click()
      }
      await setup.getByRole('button', { name: 'Rythme visé, plus' }).click()
      await expect(setup.getByText('5:30 /km')).toBeVisible()
      await expectSound(page)
      await page.clock.install()
      await setup.getByRole('button', { name: 'Démarrer' }).click()

      const live = page.getByTestId('activity-live')
      const step = page.getByTestId('distance-step')
      await expect(step).toContainText('Échauffement')
      await page.clock.fastForward(61_000)
      await expect(step).toContainText('Vite 1 sur 6')
      await expect(step).toContainText('400 m, cible 2:12')
      await expectFits(page)
      await page.clock.fastForward(100_000)
      await live.getByRole('button', { name: 'Étape suivante' }).click()
      await expect(step).toContainText('Récup')
      await expect(step).toContainText(/400 m en 1:4\d/)
      await expect(live.getByRole('button', { name: 'Revenir à l’étape d’avant' })).toBeVisible()
      await expectFits(page)

      // App rechargée pendant la récup : la séance reprend à la bonne étape.
      await page.reload()
      await expect(step).toContainText('Récup')
      await page.clock.fastForward(95_000)
      await expect(step).toContainText('Vite 2 sur 6')
      await save(page)
      await page.getByRole('button', { name: 'Enregistrer' }).click()
      await expect(page.getByTestId('activity-detail').getByRole('heading', { name: '1 × 400 m' })).toBeVisible()
      await expectSound(page)
      const { distance_m, details } = inserted[0]!.activity.data
      expect(distance_m).toBeNull()
      expect((details.steps as Array<{ kind: string }>).map(({ kind }) => kind)).toEqual(['warm', 'fast', 'rest', 'fast'])
    })

    test('natation : mètres et rythme aux 100 m, objectif gardé pour la fois suivante', async ({ page }) => {
      test.setTimeout(120_000)
      await mockBackend(page)
      const setup = await openSetup(page, 'Natation')
      await setup.getByRole('button', { name: 'Objectif' }).click()
      await expect(setup.getByText(/^1\s000 m$/)).toBeVisible()
      await setup.getByRole('button', { name: 'Distance, moins' }).click()
      await setup.getByRole('button', { name: 'Rythme visé, plus' }).click()
      await expectSound(page)
      await page.clock.install()
      await setup.getByRole('button', { name: 'Démarrer' }).click()
      const live = page.getByTestId('activity-live')
      await page.clock.fastForward(70_000)
      await live.getByRole('button', { name: 'Tour', exact: true }).click()
      await expect(live.getByText('mètres sur 900')).toBeVisible()
      await expect(live.getByText('Rythme /100 m')).toBeVisible()
      await expect(live.getByText(/0:0\d de retard sur ton rythme/)).toBeVisible()
      await expectFits(page)
      await live.getByRole('button', { name: 'Terminer' }).click()
      await page.getByRole('button', { name: 'Supprimer cette séance' }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
      await expect(page).toHaveURL(/\/app\/sessions/)
      await page.goto('/app/sport?sport=swimming')
      await expect(page.getByRole('button', { name: 'Objectif' })).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByText('900 m', { exact: true })).toBeVisible()
    })

    test('trail déjà fait : distance et dénivelé', async ({ page }) => {
      const inserted = await mockBackend(page)
      await loginWithLocalAccount(page, account!)
      await dismissAccountDialogs(page)
      await page.goto('/app/sport/past?sport=trail')
      await page.getByLabel(/Distance/).fill('12,5')
      await page.getByLabel(/Dénivelé/).fill('99999')
      await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
      await page.getByLabel(/Dénivelé/).fill('640')
      await expectSound(page)
      await page.getByRole('button', { name: 'Enregistrer' }).click()
      await expect(page.getByTestId('activity-detail').getByText('640 m')).toBeVisible()
      expect(inserted[0]!.activity.data).toMatchObject({ distance_m: 12_500, details: { v: 2, climbM: 640 } })
    })
  })
}
