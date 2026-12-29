import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/** Suivi des matchs : l'envoi est capturé puis relu, rien n'est écrit sur le compte de test. */
const account = readLocalTestAccount()
const WORKOUT_ID = '00000000-0000-4000-8000-0000000b0001'

type Details = Record<string, unknown>
type Inserted = {
  title: string
  started_at: string
  ended_at: string
  activity: { data: { sport_key: string; format: string; moving_seconds: number; details: Details } }
  feedback?: { data: { perceived_effort: number } }
}

async function mockBackend(page: Page, previous: Details[] = []) {
  const inserted: Inserted[] = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const saved = inserted.at(-1)
    const data = (value: unknown) => route.fulfill({ json: { data: value } })
    if (/query ProbeWorkoutActivities/.test(query)) return data({ workout_activities: [] })
    if (/query ListPreviousActivities/.test(query)) {
      return data({
        workout_activities: previous.map((details, index) => ({
          workout_id: `00000000-0000-4000-8000-0000000c000${index}`,
          ...saved!.activity.data,
          moving_seconds: 3_600,
          details,
          workout: { started_at: `2026-11-0${9 - index}T10:00:00Z`, feedback: null },
        })),
      })
    }
    if (/query ListWorkoutActivities/.test(query)) {
      const ids = (body?.variables?.workoutIds ?? []) as string[]
      return data({
        workout_activities:
          saved && ids.includes(WORKOUT_ID)
            ? [{ workout_id: WORKOUT_ID, ...saved.activity.data, workout: { feedback: saved.feedback?.data ?? null } }]
            : [],
      })
    }
    if (query.includes('InsertWorkout(')) {
      inserted.push(body?.variables?.object as Inserted)
      return data({ insert_workouts_one: { id: WORKOUT_ID } })
    }
    const row = saved && {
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
    if (row && /query GetWorkoutById/.test(query)) return data({ workouts_by_pk: row })
    if (row && /query ListMyWorkoutsPage/.test(query)) return data({ workouts: [row] })
    return route.fallback()
  })
  return inserted
}

async function open(page: Page, sport: string, mode: 'live' | 'past' = 'live') {
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  await page.goto('/app/sport')
  if (mode === 'past') await page.getByRole('button', { name: 'Déjà faite' }).click()
  await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill(sport)
  await page.getByRole('button', { name: sport, exact: true }).click()
}

async function expectSoundScreen(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await expectNoAxeViolations(page)
}

test.describe('suivi des matchs', () => {
  test.skip(!account, 'Pas de compte de test')
  test.use({ viewport: { width: 360, height: 640 } })
  test.describe.configure({ timeout: 120_000 })

  test('padel : réglages, sets, annulation, rechargement, correction et récap', async ({ page }, info) => {
    const inserted = await mockBackend(page, [
      { v: 2, score: { us: 0, them: 2 }, sets: [[2, 6], [4, 6]], result: 'loss', against: 'léo' },
      { v: 2, score: { us: 2, them: 0 }, sets: [[6, 2], [6, 4]], result: 'win' },
    ])
    await open(page, 'Padel')
    const setup = page.getByTestId('activity-setup')
    await setup.getByRole('group', { name: 'Qui sert en premier ?' }).getByRole('button', { name: 'Nous' }).click()
    await setup.getByRole('button', { name: 'Super tie-break' }).click()
    await expectSoundScreen(page)
    await setup.getByRole('button', { name: 'Démarrer' }).click()

    const live = page.getByTestId('activity-live')
    const us = live.getByRole('button', { name: /^Nous/ })
    const them = live.getByRole('button', { name: /^Eux/ })
    await expect(us).toHaveAccessibleName('Nous 0 Au service Ajouter un jeu')
    for (let game = 0; game < 5; game += 1) await us.click()
    await them.click()
    await us.click()
    await expect(live.getByLabel('Sets joués')).toHaveText('6-1')
    await expect(live.getByText('Changez de côté')).toBeVisible()
    // L'appui qui a fermé le set s'annule aussi.
    await live.getByRole('button', { name: 'Annuler' }).click()
    await expect(us).toHaveAccessibleName(/^Nous 5/)
    await us.click()
    await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
    await expect(us).toBeInViewport({ ratio: 1 })
    await expectSoundScreen(page)
    await info.attach('padel-direct', { body: await page.screenshot(), contentType: 'image/png' })

    await page.reload()
    await expect(live.getByLabel('Sets joués')).toHaveText('6-1')
    for (let game = 0; game < 6; game += 1) await them.click()
    await expect(live.getByText('Super tie-break en 10 points')).toBeVisible()
    await us.click()
    await live.getByRole('button', { name: 'Terminer' }).click()

    const finish = page.getByTestId('activity-finish')
    await expect(finish.getByLabel('Set 1, nous')).toHaveValue('6')
    await expect(finish.getByLabel('Set 2, eux')).toHaveValue('6')
    await finish.getByLabel('Set 3, eux').fill('')
    await expect(finish.getByText('Indique les deux scores.')).toBeVisible()
    await expect(finish.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await finish.getByLabel('Set 3, nous').fill('10')
    await finish.getByLabel('Set 3, eux').fill('7')
    await finish.getByLabel('Avec').fill('Sam')
    await finish.getByLabel('Contre').fill('Léo')
    await finish.getByRole('button', { name: '6 sur 10, assez dur' }).click()
    await expectSoundScreen(page)
    await finish.getByRole('button', { name: 'Enregistrer' }).click()

    const detail = page.getByTestId('activity-detail')
    await expect(detail.getByText('6-1 0-6 10-7', { exact: true })).toBeVisible()
    await expect(detail.getByText('Victoire avec Sam contre Léo')).toBeVisible()
    await expect(detail.getByText('Le score a été corrigé à la fin.')).toBeVisible()
    await expect(detail.getByText('2 victoires sur tes 3 derniers matchs')).toBeVisible()
    await expect(detail.getByText('Contre Léo : 1 victoire, 1 défaite')).toBeVisible()
    await expectSoundScreen(page)
    await info.attach('padel-recap', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })

    expect(inserted).toHaveLength(1)
    expect(inserted[0]!.activity.data).toMatchObject({
      sport_key: 'padel',
      format: 'match',
      details: { v: 2, score: { us: 2, them: 1 }, result: 'win', sets: [[6, 1], [0, 6], [10, 7]], partner: 'Sam' },
    })
    await page.goto('/app/sessions?tab=history')
    await expect(page.getByTestId('activity-history-card')).toContainText('Victoire 6-1 0-6 10-7')
  })

  test('basket : paniers à trois points, part de l’athlète, retirée si le panier est annulé', async ({ page }, info) => {
    const inserted = await mockBackend(page)
    await open(page, 'Basket')
    const live = page.getByTestId('activity-live')
    await live.getByRole('button', { name: 'Nous, 0. Ajouter 3 points' }).click()
    await live.getByRole('button', { name: 'J’ai marqué' }).click()
    await live.getByRole('button', { name: 'Eux, 0. Ajouter 2 points' }).click()
    await live.getByRole('button', { name: 'Nous, 3. Ajouter 2 points' }).click()
    await live.getByRole('button', { name: 'J’ai marqué' }).click()
    await expect(live.getByRole('button', { name: 'J’ai marqué' })).toHaveAttribute('aria-pressed', 'true')
    await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
    await expectSoundScreen(page)
    await info.attach('basket-direct', { body: await page.screenshot(), contentType: 'image/png' })
    await live.getByRole('button', { name: 'Annuler' }).click()
    // Le panier suivant ne récupère pas la part du panier annulé.
    await live.getByRole('button', { name: 'Nous, 3. Ajouter 1 point' }).click()
    await expect(live.getByRole('button', { name: 'J’ai marqué' })).toHaveAttribute('aria-pressed', 'false')
    await live.getByRole('button', { name: 'Terminer' }).click()
    const finish = page.getByTestId('activity-finish')
    await expect(finish.getByLabel('Points')).toHaveValue('3')
    await finish.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('activity-detail').getByText('4 à 2', { exact: true })).toBeVisible()
    expect(inserted[0]!.activity.data.details).toMatchObject({ score: { us: 4, them: 2 }, goals: 3, values: [3, 2, 1] })
  })

  test('boxe : les rounds avancent seuls, et une pause ne les décale pas', async ({ page }, info) => {
    const inserted = await mockBackend(page)
    await page.clock.install()
    await open(page, 'Boxe')
    const setup = page.getByTestId('activity-setup')
    await setup.getByRole('button', { name: 'Durée d’un round, moins' }).click()
    for (let tap = 0; tap < 4; tap += 1) await setup.getByRole('button', { name: 'Rounds, moins' }).click()
    await expect(setup.getByText(/^6:00 en tout/)).toBeVisible()
    await expectSoundScreen(page)
    await setup.getByRole('button', { name: 'Démarrer dans 10 s' }).click()

    const live = page.getByTestId('activity-live')
    await expect(live.getByText('2 rounds de 2:30')).toBeVisible()
    await page.clock.runFor(12_000)
    await expect(live.getByText('Round 1 sur 2')).toBeVisible()
    await expectSoundScreen(page)
    await info.attach('boxe-direct', { body: await page.screenshot(), contentType: 'image/png' })
    await live.getByRole('button', { name: 'Pause' }).click()
    await page.clock.runFor(300_000)
    await expect(live.getByText('Round 1 sur 2')).toBeVisible()
    await live.getByRole('button', { name: 'Reprendre' }).click()
    await page.clock.runFor(140_000)
    await expect(live.getByText('Dernières secondes')).toBeVisible()
    await page.clock.runFor(15_000)
    await expect(live.getByText('Repos', { exact: true })).toBeVisible()
    await page.reload()
    await expect(live.getByText('Repos', { exact: true })).toBeVisible()
    await page.clock.runFor(60_000)
    await expect(live.getByText('Round 2 sur 2')).toBeVisible()
    await live.getByRole('button', { name: 'Finir ce round' }).click()
    await expect(live.getByText('C’est fini')).toBeVisible()
    await live.getByRole('button', { name: 'Encore un round' }).click()
    await expect(live.getByText('Prépare-toi')).toBeVisible()
    await live.getByRole('button', { name: 'Terminer' }).click()
    const finish = page.getByTestId('activity-finish')
    await expect(finish.getByLabel('Rounds')).toHaveValue('2')
    await finish.getByRole('button', { name: 'Sparring' }).click()
    await expectSoundScreen(page)
    await finish.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('activity-detail').getByText('2 rounds', { exact: true })).toBeVisible()
    expect(inserted[0]!.activity.data).toMatchObject({ sport_key: 'boxing', format: 'match', details: { rounds: 2, type: 'sparring' } })
    expect((inserted[0]!.activity.data.details.roundSeconds as number[])[0]).toBe(150)
  })

  test('volley déjà fait : sets ajoutés à la main, ou aucun score', async ({ page }, info) => {
    const inserted = await mockBackend(page)
    await open(page, 'Volley', 'past')
    const form = page.getByTestId('activity-past')
    await form.getByLabel('Set 1, nous').fill('25')
    await form.getByLabel('Set 1, eux').fill('20')
    await form.getByRole('button', { name: 'Ajouter un set' }).click()
    await expectSoundScreen(page)
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    const detail = page.getByTestId('activity-detail')
    await expect(detail.getByText('25-20', { exact: true })).toBeVisible()
    await expect(detail.getByText('Le film du match')).toHaveCount(0)
    await info.attach('volley-recap', { body: await page.screenshot(), contentType: 'image/png' })
    expect(inserted[0]!.activity.data.details).toMatchObject({ sets: [[25, 20]], result: 'win' })
    expect(inserted[0]!.activity.data.details).not.toHaveProperty('points')
  })
})
