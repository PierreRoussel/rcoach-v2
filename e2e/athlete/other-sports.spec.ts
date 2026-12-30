import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Suivi des autres sports : la séance envoyée est capturée puis relue telle quelle, comme le ferait
 * la base. Rien n'est écrit sur le compte de test.
 */
const account = readLocalTestAccount()
const WORKOUT_ID = '00000000-0000-4000-8000-0000000a0001'

type Inserted = {
  title: string
  started_at: string
  ended_at: string
  client_id: string
  activity?: { data: Record<string, unknown> }
  feedback?: { data: { perceived_effort: number } }
}

async function mockBackend(page: Page, { deployed = true, offline = () => false } = {}) {
  const inserted: Inserted[] = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    if (offline()) return route.abort('internetdisconnected')
    const body = route.request().postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null
    const query = body?.query ?? ''
    const saved = inserted.at(-1)
    if (/workout_activities/.test(query) && !deployed) {
      return route.fulfill({
        json: { errors: [{ message: "field 'workout_activities' not found in type: 'query_root'" }] },
      })
    }
    if (/query ProbeWorkoutActivities/.test(query)) {
      return route.fulfill({ json: { data: { workout_activities: [] } } })
    }
    if (/query ListPreviousActivities/.test(query)) {
      return route.fulfill({ json: { data: { workout_activities: [] } } })
    }
    if (/query ListWorkoutActivities/.test(query)) {
      const ids = (body?.variables?.workoutIds ?? []) as string[]
      return route.fulfill({
        json: {
          data: {
            workout_activities:
              saved && ids.includes(WORKOUT_ID)
                ? [{ workout_id: WORKOUT_ID, ...saved.activity!.data, workout: { feedback: saved.feedback?.data ?? null } }]
                : [],
          },
        },
      })
    }
    if (query.includes('InsertWorkout(')) {
      inserted.push(body?.variables?.object as Inserted)
      return route.fulfill({ json: { data: { insert_workouts_one: { id: WORKOUT_ID } } } })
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
    if (row && /query GetWorkoutById/.test(query)) {
      return route.fulfill({ json: { data: { workouts_by_pk: row } } })
    }
    if (row && /query ListMyWorkoutsPage/.test(query)) {
      return route.fulfill({ json: { data: { workouts: [row] } } })
    }
    return route.fallback()
  })
  return inserted
}

async function open(page: Page) {
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
}

/** Aucun débordement horizontal, sur un petit téléphone aussi. */
async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
}

test.describe('suivi des autres sports', () => {
  test.skip(!account, 'Pas de compte de test')
  test.use({ viewport: { width: 360, height: 640 } })

  test('course : tours, pause, rechargement, distance, ressenti, récap et historique', async ({ page }) => {
    test.setTimeout(120_000)
    const inserted = await mockBackend(page)
    await open(page)
    await page.goto('/app/sessions')
    await page.getByRole('link', { name: /un autre sport/ }).click()
    await expect(page.getByRole('heading', { name: 'Quel sport ?' })).toBeVisible()
    await expectNoOverflow(page)
    await expectNoAxeViolations(page)
    await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill('footing')
    await page.getByRole('button', { name: 'Course', exact: true }).click()
    await page.getByRole('button', { name: 'Démarrer' }).click()

    const live = page.getByTestId('activity-live')
    await expect(live.getByText('0:02')).toBeVisible()
    // Les commandes tiennent dans l'écran sans défiler.
    await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
    await expectNoOverflow(page)
    await expectNoAxeViolations(page)
    await live.getByRole('button', { name: 'Tour', exact: true }).click()
    await expect(live.getByText(/Tour 1 en/)).toBeVisible()
    await live.getByRole('button', { name: 'Pause' }).click()
    await expect(live.getByText('En pause')).toBeVisible()
    await expect(live.getByRole('button', { name: 'Tour', exact: true })).toBeDisabled()

    // App rechargée en pleine séance : tout est encore là.
    await page.reload()
    await expect(live.getByText(/Tour 1 en/)).toBeVisible()
    await live.getByRole('link', { name: 'Réduire la séance' }).click()
    await page.getByRole('link', { name: 'Reprendre la séance' }).click()
    await live.getByRole('button', { name: 'Reprendre' }).click()
    await live.getByRole('button', { name: 'Terminer' }).click()

    const finish = page.getByTestId('activity-finish')
    await finish.getByLabel(/Distance/).fill('huit')
    await expect(finish.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await finish.getByLabel(/Distance/).fill('8,2')
    await finish.getByRole('button', { name: '6 sur 10, assez dur' }).click()
    await expectNoOverflow(page)
    await expectNoAxeViolations(page)
    await finish.getByRole('button', { name: 'Enregistrer' }).click()

    const detail = page.getByTestId('activity-detail')
    await expect(detail.getByRole('heading', { name: 'Course' })).toBeVisible()
    await expect(detail.getByText('8,2 km', { exact: true })).toBeVisible()
    await expect(detail.getByTestId('activity-effort')).toBeVisible()
    await expect(page.getByText('Exercices', { exact: true })).toHaveCount(0)
    await expectNoOverflow(page)
    await expectNoAxeViolations(page)

    expect(inserted).toHaveLength(1)
    expect(inserted[0]).toMatchObject({
      title: 'Course',
      feedback: { data: { perceived_effort: 6 } },
      activity: { data: { sport_key: 'running', format: 'distance', entry: 'live', distance_m: 8200 } },
    })

    // Cardio de la montre, rangé dans le détail privé : l'effort est alors mesuré.
    const perMinute = [118, 131, 142, 150, 0, 163, 171, 168, 159, 146, 137, 128]
    const data = inserted[0]!.activity!.data
    data.details = { ...(data.details as object), hr: { avg: 147, max: 176, ref: 190, perMinute } }
    await page.reload()
    await expect(detail.getByText('147 bpm')).toBeVisible()
    await expect(detail.getByText('4 minutes à 80 % ou plus de ton maximum.')).toBeVisible()
    await expectNoOverflow(page)
    await expectNoAxeViolations(page)
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true })

    await page.goto('/app/sessions?tab=history')
    await expect(page.getByTestId('activity-history-card')).toContainText('8,2 km en')
    // La séance enregistrée n'est plus proposée à la reprise.
    await expect(page.getByTestId('activity-resume-fab')).toHaveCount(0)
  })

  test('déjà faite : un sport absent de la liste se note après coup', async ({ page }) => {
    const inserted = await mockBackend(page)
    await open(page)
    await page.goto('/app/sport')
    await page.getByRole('button', { name: 'Déjà faite' }).click()
    await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill('Quidditch')
    await page.getByRole('button', { name: 'Ajouter « Quidditch »' }).click()
    const form = page.getByTestId('activity-past')
    await expect(form.getByRole('heading', { name: 'Quidditch' })).toBeVisible()
    await form.getByLabel('Durée en minutes').fill('9999')
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(form.getByRole('alert')).toContainText('24 heures')
    await form.getByLabel('Durée en minutes').fill('40')
    await form.getByRole('button', { name: '5 minutes de moins' }).click()
    await expectNoOverflow(page)
    await expectNoAxeViolations(page)
    await form.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByTestId('activity-detail').getByRole('heading', { name: 'Quidditch' })).toBeVisible()
    expect(inserted[0]).toMatchObject({
      title: 'Quidditch',
      activity: { data: { sport_key: 'other', sport_label: 'Quidditch', entry: 'manual', moving_seconds: 2100 } },
    })
    expect(inserted[0]).not.toHaveProperty('feedback')
  })

  test('match compté au doigt, terminé sans réseau puis envoyé une seule fois', async ({ page }) => {
    test.setTimeout(120_000)
    let offline = false
    const inserted = await mockBackend(page, { offline: () => offline })
    await open(page)
    await page.goto('/app/sport')
    await page.getByRole('searchbox', { name: 'Chercher un sport' }).fill('Handball')
    await page.getByRole('button', { name: 'Handball', exact: true }).click()
    const live = page.getByTestId('activity-live')
    await live.getByRole('button', { name: /^Nous/ }).click()
    await live.getByRole('button', { name: /^Nous/ }).click()
    await live.getByRole('button', { name: /^Eux/ }).click()
    await live.getByRole('button', { name: 'Annuler' }).click()
    await expect(live.getByRole('button', { name: 'Nous 2 Ajouter un but' })).toBeVisible()
    await expect(live.getByRole('button', { name: 'Eux 0 Ajouter un but' })).toBeVisible()
    await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
    offline = true
    await live.getByRole('button', { name: 'Terminer' }).click()
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Séance gardée sur ton téléphone')).toBeVisible()
    expect(inserted).toHaveLength(0)
    offline = false
    await page.reload()
    await expect.poll(() => inserted.length).toBe(1)
    expect(inserted[0]!.activity!.data).toMatchObject({ details: { v: 2, points: ['us', 'us'], score: { us: 2, them: 0 } } })
  })

  test('cours : le geste du format, puis suppression sans enregistrer', async ({ page }) => {
    const inserted = await mockBackend(page)
    await open(page)
    for (const [sport, action, result] of [
      ['Yoga', 'Marquer', '1 moment marqué'],
    ] as const) {
      await page.goto('/app/sport')
      await page.getByRole('button', { name: sport, exact: true }).click()
      const live = page.getByTestId('activity-live')
      await live.getByRole('button', { name: action }).click()
      await expect(live.getByText(result, { exact: true })).toBeVisible()
      await expect(live.getByRole('button', { name: 'Terminer' })).toBeInViewport({ ratio: 1 })
      await expectNoAxeViolations(page)
      await live.getByRole('button', { name: 'Terminer' }).click()
      await page.getByRole('button', { name: 'Supprimer cette séance' }).click()
      await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
      await expect(page).toHaveURL(/\/app\/sessions/)
    }
    expect(inserted).toHaveLength(0)
  })

  test('une seule séance à la fois, et l’EMOM reste où il était', async ({ page }) => {
    await mockBackend(page)
    await open(page)
    await page.goto('/app/sport')
    await page.getByRole('button', { name: 'Yoga', exact: true }).click()
    await page.getByRole('link', { name: 'Réduire la séance' }).click()
    await page.goto('/app/workout/active')
    await expect(page.getByRole('radio', { name: 'EMOM' })).toBeVisible()
    await page.getByRole('button', { name: /^Démarrer/ }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText('Une séance est déjà en cours')
    await dialog.getByRole('button', { name: 'Garder ma séance' }).click()
    await page.goto('/app/sessions')
    await expect(page.getByTestId('activity-resume-fab')).toContainText('Yoga')
  })

  test('base pas encore à jour : aucune entrée, rien ne casse', async ({ page }) => {
    await mockBackend(page, { deployed: false })
    await open(page)
    await page.goto('/app/sessions')
    await expect(page.getByRole('link', { name: 'Démarrer une séance' })).toBeVisible()
    await expect(page.getByRole('link', { name: /un autre sport/ })).toHaveCount(0)
  })
})
