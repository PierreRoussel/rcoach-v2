import { expect, test, type Locator, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/** Suivi libre : un geste par sport. L'envoi est capturé puis relu ; rien n'est écrit sur le compte de test. */
const account = readLocalTestAccount()
const WORKOUT_ID = '00000000-0000-4000-8000-0000000f0001'

type Activity = { sport_key: string; details: Record<string, unknown> } & Record<string, unknown>
type Inserted = { title: string; started_at: string; ended_at: string; activity: { data: Activity } }

async function mockBackend(page: Page, previousDetails?: Record<string, unknown>) {
  const inserted: Inserted[] = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const saved = inserted.at(-1)
    const activity = saved && { workout_id: WORKOUT_ID, distance_m: null, ...saved.activity.data, workout: { feedback: null } }
    const reply = (data: unknown) => route.fulfill({ json: { data } })
    if (/query ProbeWorkoutActivities/.test(query)) return reply({ workout_activities: [] })
    if (/query ListPreviousActivities/.test(query)) {
      const previous = activity && previousDetails && {
        ...activity,
        workout_id: '00000000-0000-4000-8000-0000000f0002',
        details: previousDetails,
        workout: { started_at: '2026-01-05T10:00:00Z', feedback: null },
      }
      return reply({ workout_activities: previous ? [previous] : [] })
    }
    if (/query ListWorkoutActivities/.test(query)) return reply({ workout_activities: activity ? [activity] : [] })
    if (query.includes('InsertWorkout(')) {
      inserted.push(body?.variables?.object as Inserted)
      return reply({ insert_workouts_one: { id: WORKOUT_ID } })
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
    if (row && /query GetWorkoutById/.test(query)) return reply({ workouts_by_pk: row })
    if (row && /query ListMyWorkoutsPage/.test(query)) return reply({ workouts: [row] })
    return route.fallback()
  })
  return inserted
}

async function choose(page: Page, sport: string, name: string | RegExp = sport) {
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  await page.goto('/app/sport')
  await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill(sport)
  await page.getByRole('button', { name, exact: typeof name === 'string' }).click()
}

async function expectFits(page: Page, live?: Locator) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await expectNoAxeViolations(page)
  if (live) await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
}

test.describe('suivi libre', () => {
  test.skip(!account, 'Pas de compte de test')
  test.use({ viewport: { width: 360, height: 640 } })

  test('escalade : cotation gardée, flash, raté, annulation, rechargement, pyramide et progrès', async ({ page }) => {
    test.setTimeout(120_000)
    const inserted = await mockBackend(page, { v: 1, climbs: [{ mode: 'bloc', grade: '5', outcome: 'top' }] })
    await choose(page, 'Escalade')
    const live = page.getByTestId('activity-live')
    await live.getByRole('button', { name: 'Flash' }).click()
    await live.getByRole('button', { name: 'Cotation plus dure' }).click()
    await live.getByRole('button', { name: 'Cotation plus dure' }).click()
    await expect(live.getByText('6A', { exact: true })).toBeVisible()
    await live.getByRole('button', { name: 'Raté' }).click()
    await live.getByRole('button', { name: 'Réussi', exact: true }).click()
    await live.getByRole('button', { name: 'Réussi', exact: true }).click()
    await expect(live.getByText('réussis', { exact: true })).toBeVisible()
    await live.getByRole('button', { name: 'Annuler le dernier' }).click()
    await expect(live.getByText('2', { exact: true })).toBeVisible()
    await expectFits(page, live)

    await live.getByRole('button', { name: 'Pause' }).click()
    await expect(live.getByRole('button', { name: 'Flash' })).toBeDisabled()
    await page.reload()
    await expect(live.getByText('2', { exact: true })).toBeVisible()
    await expect(live.getByText('6A', { exact: true })).toBeVisible()
    await live.getByRole('button', { name: 'Terminer' }).click()

    const finish = page.getByTestId('activity-finish')
    await finish.getByLabel(/Une note/).fill('Dévers jaune presque.')
    await expectFits(page)
    await finish.getByRole('button', { name: 'Enregistrer' }).click()

    const detail = page.getByTestId('activity-detail')
    await expect(detail.getByText('6A réussi, contre 5 la fois d’avant.')).toBeVisible()
    await expect(detail.getByRole('listitem').filter({ hasText: '6A' })).toContainText('1 sur 2')
    await expect(detail.getByText('Dont 1 du premier coup.')).toBeVisible()
    await expect(detail.getByText('Dévers jaune presque.')).toBeVisible()
    await expectFits(page)
    expect(inserted).toHaveLength(1)
    expect(inserted[0]!.activity.data).toMatchObject({
      sport_key: 'climbing',
      format: 'free',
      details: {
        v: 1,
        note: 'Dévers jaune presque.',
        climbs: [
          { mode: 'bloc', grade: '5', outcome: 'flash' },
          { mode: 'bloc', grade: '6A', outcome: 'fail' },
          { mode: 'bloc', grade: '6A', outcome: 'top' },
        ],
      },
    })
    // La note est privée : elle ne part pas dans la note de séance, que les amis peuvent lire.
    expect(JSON.stringify({ ...inserted[0], activity: null })).not.toContain('Dévers')

    await page.goto('/app/sessions?tab=history')
    await expect(page.getByTestId('activity-history-card')).toContainText('2 réussis jusqu’au 6A')
  })

  test('golf : coups par trou, annulation d’un changement de trou, carte', async ({ page }) => {
    const inserted = await mockBackend(page)
    await choose(page, 'Golf')
    const live = page.getByTestId('activity-live')
    const stroke = live.getByRole('button', { name: 'Coup', exact: true })
    const next = live.getByRole('button', { name: 'Trou suivant' })
    await expect(next).toBeDisabled()
    for (let index = 0; index < 4; index += 1) await stroke.click()
    await next.click()
    await expect(live.getByText('Trou 2')).toBeVisible()
    await live.getByRole('button', { name: 'Annuler le dernier' }).click()
    await expect(live.getByText('Trou 1')).toBeVisible()
    await next.click()
    for (let index = 0; index < 3; index += 1) await stroke.click()
    await expectFits(page, live)
    await live.getByRole('button', { name: 'Terminer' }).click()
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    const detail = page.getByTestId('activity-detail')
    await expect(detail.getByText('Ta carte')).toBeVisible()
    await expect(detail.getByText('Coups', { exact: true })).toBeVisible()
    await expectFits(page)
    expect(inserted[0]!.activity.data.details).toEqual({ v: 1, holes: [4, 3] })
  })

  test('sport ajouté à la main : compteur, puis équitation sans aucun geste', async ({ page }) => {
    const inserted = await mockBackend(page)
    await choose(page, 'Skateboard', 'Ajouter « Skateboard »')
    const live = page.getByTestId('activity-live')
    await expectFits(page, live)
    const count = live.getByRole('button', { name: 'Compter' })
    await count.click()
    await count.click()
    await count.click()
    await live.getByRole('button', { name: 'Annuler le dernier' }).click()
    await expect(live.getByText('au compteur')).toBeVisible()
    await expectFits(page, live)
    await live.getByRole('button', { name: 'Terminer' }).click()
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('activity-detail')).toBeVisible()
    expect(inserted[0]!.activity.data.details).toEqual({ v: 1, count: 2 })

    await page.goto('/app/sport')
    await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill('cheval')
    await page.getByRole('button', { name: 'Équitation' }).click()
    await expect(live.getByText('Range ton téléphone', { exact: false })).toBeVisible()
    await expectFits(page, live)
  })

  test('ski déjà fait : nombre refusé s’il est nul, puis enregistré avec le progrès', async ({ page }) => {
    const inserted = await mockBackend(page, { v: 1, count: 12 })
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    await page.goto('/app/sport/past?sport=skiing')
    const form = page.getByTestId('activity-past')
    await form.getByLabel(/Descentes/).fill('0')
    await expect(form.getByRole('alert')).toContainText('entre 1 et 999')
    await expect(form.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await form.getByLabel(/Descentes/).fill('15')
    await expectFits(page)
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('activity-detail').getByText('3 descentes de plus que la fois d’avant.')).toBeVisible()
    expect(inserted[0]!.activity.data).toMatchObject({ entry: 'manual', details: { v: 1, count: 15 } })
  })
})
