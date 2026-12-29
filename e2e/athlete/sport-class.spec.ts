import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/** Yoga, Pilates et cours. Les envois sont capturés : rien n'est écrit sur le compte de test. */
const account = readLocalTestAccount()
const WORKOUT_ID = '00000000-0000-4000-8000-0000000c0001'

type Inserted = {
  title: string
  started_at: string
  ended_at: string
  activity: { data: { details: Record<string, unknown> } & Record<string, unknown> }
  feedback?: { data: { perceived_effort: number } }
}

const pastClass = (daysAgo: number, details: Record<string, unknown>) => ({
  workout_id: `00000000-0000-4000-8000-0000000c01${String(daysAgo).padStart(2, '0')}`,
  sport_key: 'pilates',
  sport_label: 'Pilates',
  format: 'class',
  entry: 'live',
  moving_seconds: 3000,
  distance_m: null,
  details,
  workout: { started_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(), feedback: null },
})

async function mockBackend(page: Page, previous: unknown[] = []) {
  const inserted: Inserted[] = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const saved = inserted.at(-1)
    if (/query ProbeWorkoutActivities/.test(query)) return route.fulfill({ json: { data: { workout_activities: [] } } })
    if (/query ListPreviousActivities/.test(query)) {
      return route.fulfill({ json: { data: { workout_activities: previous } } })
    }
    if (/query ListWorkoutActivities/.test(query)) {
      const rows = saved
        ? [
            {
              workout_id: WORKOUT_ID,
              ...saved.activity.data,
              workout: { started_at: saved.started_at, feedback: saved.feedback?.data ?? null },
            },
          ]
        : []
      return route.fulfill({ json: { data: { workout_activities: rows } } })
    }
    if (query.includes('InsertWorkout(')) {
      inserted.push(body?.variables?.object as Inserted)
      return route.fulfill({ json: { data: { insert_workouts_one: { id: WORKOUT_ID } } } })
    }
    if (saved && /query GetWorkoutById/.test(query)) {
      return route.fulfill({
        json: {
          data: {
            workouts_by_pk: {
              id: WORKOUT_ID,
              title: saved.title,
              started_at: saved.started_at,
              ended_at: saved.ended_at,
              notes: null,
              share_token: null,
              workout_template_id: null,
              adjustment: null,
              workout_exercises: [],
            },
          },
        },
      })
    }
    return route.fallback()
  })
  return inserted
}

async function open(page: Page) {
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  await page.goto('/app/sport')
}

async function check(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await expectNoAxeViolations(page)
}

test.describe('suivi des cours', () => {
  test.skip(!account, 'Pas de compte de test')
  test.use({ viewport: { width: 360, height: 640 } })

  test('Pilates : moments, écran tamisé, zones, reprise du dernier cours et récap', async ({ page }) => {
    test.setTimeout(120_000)
    const zones = { core: 2, back: 2, hips: 2, legs: 2, arms: 1, mobility: 2 }
    const inserted = await mockBackend(page, [
      pastClass(3, { v: 2, style: 'reformer', teacher: 'Claire', place: 'Studio du canal', springs: '2 rouges', zones }),
      pastClass(6, { v: 2, zones }),
      pastClass(9, { v: 1, moments: [{ t: 60 }] }),
    ])
    await open(page)
    await page.getByRole('button', { name: 'Pilates', exact: true }).click()

    const live = page.getByTestId('activity-live')
    const mark = live.getByRole('button', { name: 'Marquer' })
    await mark.click()
    await mark.click()
    await expect(live.getByText('2 moments marqués', { exact: true })).toBeVisible()
    await live.getByRole('button', { name: 'Annuler le dernier moment' }).click()
    await expect(live.getByText('1 moment marqué', { exact: true })).toBeVisible()
    await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
    await check(page)

    // Tamisé : le premier appui rallume, sans rien marquer.
    const dim = page.getByRole('dialog', { name: 'Écran tamisé' })
    await live.getByRole('button', { name: 'Tamiser l’écran' }).click()
    await expect(dim).toBeVisible()
    await check(page)
    await dim.getByRole('button').click()
    await expect(dim).toHaveCount(0)
    await live.getByRole('button', { name: 'Tamiser l’écran' }).click()
    await page.keyboard.press('Escape')
    await expect(dim).toHaveCount(0)
    await expect(live.getByText('1 moment marqué', { exact: true })).toBeVisible()
    await live.getByRole('button', { name: 'Terminer' }).click()

    const finish = page.getByTestId('activity-finish')
    await finish.getByRole('button', { name: 'Ajouter des détails' }).click()
    await finish.getByLabel('Prof').fill('Samir')
    await finish.getByRole('button', { name: 'Comme la dernière fois' }).click()
    await expect(finish.getByRole('button', { name: 'Reformer' })).toHaveAttribute('aria-pressed', 'true')
    await expect(finish.getByLabel('Prof')).toHaveValue('Samir')
    await expect(finish.getByLabel('Ressorts')).toHaveValue('2 rouges')
    const core = finish.getByRole('button', { name: /^Centre/ })
    for (const word of ['un peu', 'bien', 'beaucoup']) {
      await core.click()
      await expect(core).toContainText(word)
    }
    await finish.getByRole('button', { name: /^Dos/ }).click()
    await finish.getByLabel(/^Nom du moment/).fill('Premier teaser')
    await finish.getByRole('button', { name: '4 sur 10, tranquille' }).click()
    await check(page)

    // App rechargée avant d'enregistrer : la saisie est encore là.
    await page.reload()
    await expect(finish.getByLabel(/^Nom du moment/)).toHaveValue('Premier teaser')
    await expect(core).toContainText('beaucoup')
    await finish.getByRole('button', { name: 'Enregistrer' }).click()

    const detail = page.getByTestId('activity-detail')
    await expect(detail.getByRole('heading', { name: 'Ce qui a travaillé' })).toBeVisible()
    await expect(detail.getByText('Premier teaser')).toBeVisible()
    await expect(detail.getByText('Studio du canal')).toBeVisible()
    await expect(detail.getByText('4 cours')).toBeVisible()
    await expect(detail.getByText('Les bras ont le moins travaillé sur tes derniers cours.')).toBeVisible()
    await check(page)
    expect(inserted).toHaveLength(1)
    expect(inserted[0]!.activity.data).toMatchObject({
      sport_key: 'pilates',
      format: 'class',
      details: {
        v: 2,
        style: 'reformer',
        zones: { core: 3, back: 1 },
        teacher: 'Samir',
        place: 'Studio du canal',
        springs: '2 rouges',
        moments: [{ label: 'Premier teaser' }],
      },
    })
  })

  test('yoga déjà fait : rien d’obligatoire, pas de reprise au premier cours', async ({ page }) => {
    const inserted = await mockBackend(page)
    await open(page)
    await page.getByRole('button', { name: 'Déjà faite' }).click()
    await page.getByRole('button', { name: 'Yoga', exact: true }).click()
    const form = page.getByTestId('activity-past')
    await expect(form.getByRole('button', { name: 'Vinyasa' })).toBeVisible()
    await expect(form.getByRole('button', { name: 'Reformer' })).toHaveCount(0)
    await expect(form.getByRole('button', { name: 'Comme la dernière fois' })).toHaveCount(0)
    await check(page)
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('activity-detail').getByRole('heading', { name: 'Yoga' })).toBeVisible()
    expect(inserted[0]!.activity.data.details).toEqual({ v: 2 })
  })
})
