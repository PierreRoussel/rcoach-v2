import { expect, test, type Locator, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Suivi WOD. L'horloge est simulée et rien n'est écrit sur le compte de test.
 * Moins de six minutes simulées par parcours : au-delà, la session partagée entre les tests expire.
 */
const account = readLocalTestAccount()
const WORKOUT_ID = '00000000-0000-4000-8000-0000000a0002'

type Activity = { moving_seconds: number; details: Record<string, unknown> } & Record<string, unknown>
type Inserted = { title: string; activity: { data: Activity } } & Record<string, unknown>

async function mockBackend(page: Page, previous: unknown[] = []) {
  const inserted: Inserted[] = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const saved = inserted.at(-1)
    if (/query ProbeWorkoutActivities/.test(query)) return route.fulfill({ json: { data: { workout_activities: [] } } })
    if (/query ListPreviousActivities/.test(query)) {
      // Sans filtre sur le nom : une séance notée « CrossFit » se compare encore à « Cross-training ».
      expect(body?.variables).toMatchObject({ sportKey: expect.any(String) })
      expect(body?.variables?.label).toEqual({})
      return route.fulfill({ json: { data: { workout_activities: previous } } })
    }
    if (/query ListWorkoutActivities/.test(query)) {
      return route.fulfill({
        json: { data: { workout_activities: saved ? [{ workout_id: WORKOUT_ID, ...saved.activity.data, workout: { feedback: null } }] : [] } },
      })
    }
    if (query.includes('InsertWorkout(')) {
      inserted.push(body?.variables?.object as Inserted)
      return route.fulfill({ json: { data: { insert_workouts_one: { id: WORKOUT_ID } } } })
    }
    if (saved && /query GetWorkoutById/.test(query)) {
      const { title, started_at, ended_at } = saved
      return route.fulfill({
        json: {
          data: {
            workouts_by_pk: {
              id: WORKOUT_ID, title, started_at, ended_at, notes: null, share_token: null,
              workout_template_id: null, adjustment: null, workout_exercises: [],
            },
          },
        },
      })
    }
    return route.fallback()
  })
  return inserted
}

async function prepare(page: Page, sport: string): Promise<Locator> {
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  await page.clock.install()
  await page.goto('/app/sport')
  await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill(sport)
  await page.getByRole('button', { name: sport, exact: true }).click()
  const setup = page.getByTestId('activity-setup')
  await expect(setup.getByRole('group', { name: 'Chrono' })).toBeVisible()
  return setup
}

async function start(page: Page, setup: Locator): Promise<Locator> {
  await setup.getByRole('button', { name: 'Démarrer dans 10 s' }).click()
  const live = page.getByTestId('activity-live')
  await expect(live.getByText('Prépare-toi').first()).toBeVisible()
  await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
  await page.clock.runFor(10_000)
  return live
}

async function addMove(setup: Locator, name: string, reps: string, kg?: string) {
  await setup.getByRole('button', { name: 'Ajouter un mouvement' }).click()
  const editor = setup.getByTestId('wod-move-editor')
  await expect(editor.getByLabel('Mouvement')).toBeFocused()
  await editor.getByLabel('Mouvement').fill(name.slice(0, 5))
  await editor.getByRole('button', { name, exact: true }).click()
  await editor.getByLabel('Quantité').fill(reps)
  if (kg) await editor.getByLabel(/Charge/).fill(kg)
  await editor.getByRole('button', { name: 'OK' }).click()
}

/** L'écran en direct tient sans défiler, libellés des boutons compris. */
async function expectNoScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0)
}

async function expectSoundLayout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await expectNoAxeViolations(page)
}

const shot = (page: Page, name: string) =>
  process.env.WOD_SHOTS ? page.screenshot({ path: `${process.env.WOD_SHOTS}/${name}.png` }) : undefined

test.describe('suivi WOD', () => {
  test.skip(!account, 'Pas de compte de test')
  test.use({ viewport: { width: 360, height: 640 } })
  test.setTimeout(120_000)

  test('AMRAP : préparer, compter, finir à l’heure, noter et comparer', async ({ page }) => {
    const moves = [['Tractions', 5], ['Pompes', 10], ['Squats', 15]].map(([name, reps]) => ({ name, reps: [reps], unit: 'reps', kg: null }))
    const inserted = await mockBackend(page, [
      {
        workout_id: '00000000-0000-4000-8000-0000000a0003', sport_key: 'crossfit', sport_label: 'CrossFit', format: 'wod',
        entry: 'live', moving_seconds: 180, distance_m: null,
        details: { v: 2, plan: { type: 'amrap', minutes: 3, moves }, rounds: [100], extra: 20 },
        workout: { started_at: '2026-12-04T11:30:00Z', feedback: null },
      },
    ])
    const setup = await prepare(page, 'Cross-training')
    for (const { name, reps } of moves) await addMove(setup, String(name), String(reps[0]))
    for (let minute = 12; minute > 3; minute -= 1) await setup.getByRole('button', { name: 'Durée : moins' }).click()
    await expectSoundLayout(page)
    await shot(page, '1-amrap-preparer')

    const live = await start(page, setup)
    await page.clock.runFor(40_000)
    await live.getByRole('button', { name: 'Tour fini' }).click()
    // Rebond du doigt : un seul tour compté.
    await live.getByRole('button', { name: 'Tour fini' }).click()
    await expect(live.getByText('1 tour', { exact: true })).toBeVisible()
    await page.clock.runFor(45_000)
    await live.getByRole('button', { name: 'Tour fini' }).click()
    await expect(live.getByText('2 tours', { exact: true })).toBeVisible()
    await page.clock.runFor(30_000)
    await live.getByRole('button', { name: 'Tour fini' }).click()
    await live.getByRole('button', { name: 'Annuler le dernier tour' }).click()
    await expect(live.getByText('2 tours', { exact: true })).toBeVisible()
    await expectNoScroll(page)
    await expectSoundLayout(page)
    await shot(page, '2-amrap-en-direct')

    // Écran rallumé une minute après la fin : la séance dure quand même 3:00.
    await page.clock.fastForward('02:30')
    const finish = page.getByTestId('activity-finish')
    await expect(finish.getByText('3:00', { exact: true })).toBeVisible()
    await finish.getByRole('button', { name: 'Après Tractions' }).click()
    for (let rep = 0; rep < 7; rep += 1) await finish.getByRole('button', { name: 'Reps en plus : plus' }).click()
    await expectSoundLayout(page)
    await shot(page, '3-amrap-score')
    await finish.getByRole('button', { name: 'Enregistrer' }).click()

    const detail = page.getByTestId('activity-detail')
    await expect(detail.getByTestId('wod-headline')).toContainText('tours + 12')
    await expect(detail.getByTestId('wod-comparison')).toContainText('22 reps de plus que la dernière fois')
    await expect(detail.getByText('72', { exact: true })).toBeVisible()
    await expectSoundLayout(page)
    await shot(page, '4-amrap-recap')
    expect(inserted).toHaveLength(1)
    const { moving_seconds, details } = inserted[0]!.activity.data
    expect(moving_seconds).toBe(180)
    expect(details).toMatchObject({ v: 2, extra: 12, plan: { type: 'amrap', minutes: 3 } })
    expect(details.rounds).toHaveLength(2)
  })

  test('For time 21-15-9 : le dernier tour arrête le chrono', async ({ page }) => {
    const inserted = await mockBackend(page)
    const setup = await prepare(page, 'Cross-training')
    await setup.getByRole('button', { name: 'For time' }).click()
    await addMove(setup, 'Thrusters', '21-15-9', '40')
    await expect(setup.getByText('21-15-9')).toBeVisible()
    const live = await start(page, setup)
    await expect(live.getByText('Tour 1 sur 3')).toBeVisible()
    await page.clock.runFor(100_000)
    await live.getByRole('button', { name: 'Tour fini' }).click()
    await expect(live.getByRole('listitem')).toContainText('15')
    await page.reload()
    await expect(live.getByText('Tour 2 sur 3')).toBeVisible()
    await shot(page, '5-for-time')
    await page.clock.runFor(80_000)
    await live.getByRole('button', { name: 'Tour fini' }).click()
    await page.clock.runFor(50_000)
    await live.getByRole('button', { name: 'Fini !' }).click()
    await page.getByTestId('activity-finish').getByRole('switch', { name: 'J’ai adapté' }).click()
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('wod-headline')).toContainText('adapté')
    await expect(page.getByTestId('wod-headline')).toContainText('terminé')
    expect(inserted[0]!.activity.data.details).toMatchObject({ scaled: true, plan: { moves: [{ reps: [21, 15, 9], kg: 40 }] } })
    expect(inserted[0]!.activity.data.details.rounds).toHaveLength(3)
  })

  test('Tabata : les phases s’enchaînent seules jusqu’à la fin', async ({ page }) => {
    const inserted = await mockBackend(page)
    const live = await start(page, await prepare(page, 'HIIT'))
    const panel = live.getByTestId('wod-interval')
    await expect(panel).toHaveAttribute('data-phase', 'work')
    await expect(panel).toContainText('Effort 1 sur 8')
    await expectNoScroll(page)
    await expectSoundLayout(page)
    await shot(page, '6-tabata-effort')
    await page.clock.runFor(21_000)
    await expect(panel).toHaveAttribute('data-phase', 'rest')
    await expectSoundLayout(page)
    await page.clock.runFor(220_000)
    const finish = page.getByTestId('activity-finish')
    await expect(finish.getByText('3:50', { exact: true })).toBeVisible()
    for (let index = 1; index <= 8; index += 1) await finish.getByLabel(`Intervalle ${index}`, { exact: true }).fill(String(20 - index))
    await expectSoundLayout(page)
    await finish.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('wod-headline')).toContainText('reps au plus faible')
    expect(inserted[0]!.activity.data).toMatchObject({ moving_seconds: 230, details: { reps: [19, 18, 17, 16, 15, 14, 13, 12] } })
  })

  test('Hyrox : une étape à la fois', async ({ page }) => {
    await mockBackend(page)
    const live = await start(page, await prepare(page, 'Hyrox'))
    await expect(live.getByText('Étape 1 sur 16')).toBeVisible()
    await page.clock.runFor(300_000)
    await live.getByRole('button', { name: 'Étape finie' }).click()
    await expect(live.getByText(/SkiErg/)).toBeVisible()
    await expectNoScroll(page)
    await expectSoundLayout(page)
    await shot(page, '7-stations')
  })

  test('EMOM : ouvre la séance EMOM existante', async ({ page }) => {
    await mockBackend(page)
    const setup = await prepare(page, 'Cross-training')
    await setup.getByRole('button', { name: 'EMOM' }).click()
    await expectSoundLayout(page)
    await setup.getByRole('button', { name: 'Ouvrir l’EMOM' }).click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await page.clock.runFor(11_000)
    await expect(page.getByText('Minute 1 / 12').first()).toBeVisible()
  })

  test('déjà faite : nom, tours et reps', async ({ page }) => {
    const inserted = await mockBackend(page)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    await page.goto('/app/sport/past?sport=crossfit')
    const form = page.getByTestId('activity-past')
    await form.getByLabel(/Nom du WOD/).fill('WOD du mardi')
    await form.getByLabel('Tours', { exact: true }).fill('cinq')
    await expect(form.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await form.getByLabel('Tours', { exact: true }).fill('5')
    await form.getByLabel('Reps en plus').fill('8')
    await expectSoundLayout(page)
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('wod-headline')).toContainText('tours + 8')
    expect(inserted[0]!.activity.data.details).toMatchObject({ v: 2, count: 5, extra: 8, plan: { name: 'WOD du mardi' } })
  })
})
