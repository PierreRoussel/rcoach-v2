import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { blockGraphqlMutations, type CapturedMutation } from '../helpers/graphql-guard'
import {
  dismissAccountDialogs,
  E2E_FIXED_NOW,
  freezeClock,
  NHOST_GRAPHQL_URL,
  prepareStablePage,
} from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/**
 * SPEC-ATH-024 : stats au poids du corps et max de reps. Le compte de test vit sur la
 * base de production : séances et pesées sont simulées, toutes les mutations interceptées.
 */
const account = readLocalTestAccount()

const DAY_MS = 86_400_000
const PULL_UP_ID = '00000000-0000-4000-8000-0000000000b1'
const PLANK_ID = '00000000-0000-4000-8000-0000000000b2'
const PUSH_UP_ID = '00000000-0000-4000-8000-0000000000b3'
const daysAgo = (days: number) => new Date(E2E_FIXED_NOW.getTime() - days * DAY_MS).toISOString()

type SetFixture = { reps?: number; weight_kg?: number; rpe?: number; duration_seconds?: number }

function line(id: string, name: string, nameFr: string, muscle: string, sets: SetFixture[], key: string) {
  return {
    id: `line-${key}`,
    equipment: 'bodyweight',
    tracking_mode: null,
    exercise: {
      id,
      name,
      name_fr: nameFr,
      muscle_group: muscle,
      equipment: 'bodyweight',
      is_public: true,
      forked_from: null,
    },
    sets: sets.map((set, index) => ({
      id: `set-${key}-${index}`,
      set_index: index,
      set_type: 'normal',
      weight_kg: set.weight_kg ?? null,
      reps: set.reps ?? null,
      rpe: set.rpe ?? null,
      duration_seconds: set.duration_seconds ?? null,
      distance_km: null,
    })),
  }
}

type Line = ReturnType<typeof line>

const pullUps = (key: string, ...sets: SetFixture[]) => line(PULL_UP_ID, 'Pull Up', 'Traction', 'back', sets, key)
const planks = (key: string, seconds: number) =>
  line(PLANK_ID, 'Plank', 'Planche', 'abs', [{ duration_seconds: seconds }], key)
const pushUps = (key: string, ...reps: number[]) =>
  line(PUSH_UP_ID, 'Push Up', 'Pompes', 'chest', reps.map((count) => ({ reps: count })), key)

function workout(days: number, ...lines: Line[]) {
  return {
    id: `00000000-0000-4000-8000-${String(days).padStart(12, '0')}`,
    title: 'Poids du corps',
    started_at: daysAgo(days),
    ended_at: daysAgo(days - 0.04),
    share_token: null,
    workout_template_id: null,
    workout_exercises: lines,
  }
}

type Workout = ReturnType<typeof workout>

const UNKNOWN_EFFORT = [workout(20, pullUps('old', { reps: 10 })), workout(3, pullUps('last', { reps: 12 }, { reps: 9 }))]

/** Lectures simulées ; le RPE enregistré se retrouve dans les lectures suivantes. */
async function mockAthlete(page: Page, workouts: Workout[], { premium = true } = {}): Promise<CapturedMutation[]> {
  const mutations = await blockGraphqlMutations(page, ({ name, variables }) => {
    if (name === 'UpdateSetRpe') {
      for (const set of workouts.flatMap((item) => item.workout_exercises).flatMap((item) => item.sets)) {
        if (set.id === variables.id) set.rpe = variables.rpe as number
      }
      return { update_sets_by_pk: variables }
    }
    if (name === 'InsertWorkout') return { insert_workouts_one: { id: PULL_UP_ID } }
    return undefined
  })
  const subscription = {
    id: 'sub',
    user_id: 'me',
    tier: 'premium',
    status: 'active',
    billing_period: 'monthly',
    current_period_end: daysAgo(-30),
    provider: 'stripe',
    provider_ref: null,
    trial_consumed_at: null,
    created_at: daysAgo(60),
    updated_at: daysAgo(60),
  }
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    const reply = (data: Record<string, unknown>) => route.fulfill({ json: { data } })
    switch (query.match(/(?:query|mutation)\s+(\w+)/)?.[1]) {
      case 'GetMySubscription':
        return reply({ subscriptions: premium ? [subscription] : [] })
      case 'ReconcileMySubscription':
        return reply({ reconcile_my_subscription: premium ? [subscription] : [] })
      case 'ListWeightEntries':
        return reply({
          weight_entries: [{ id: 'w', user_id: 'me', weight_kg: 80, logged_at: daysAgo(4), source: 'manual' }],
        })
      case 'GetMyLastCompletedWorkout':
      case 'ListMyWorkouts':
      case 'ListMyWorkoutsPage':
      case 'ListMyWorkoutsStatsPage':
      case 'ListMyWorkoutsStatsAllPage':
      case 'ExerciseRecordHistory':
        return reply({ workouts: [...workouts].reverse() })
      default:
        return route.fallback()
    }
  })
  await freezeClock(page)
  await loginWithLocalAccount(page, account!)
  return mutations
}

async function openExercise(page: Page, exerciseId: string, workouts: Workout[], options?: { premium?: boolean }) {
  const mutations = await mockAthlete(page, workouts, options)
  await page.goto(`/app/stats/exercises/${exerciseId}?period=3m`)
  await dismissAccountDialogs(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 })
  return mutations
}

const capacity = (page: Page) => page.getByTestId('rep-capacity-card')
const chart = (page: Page) => page.getByTestId('exercise-progress-chart')
const metricTab = (page: Page, name: string) =>
  page.getByRole('group', { name: 'Mesure affichée' }).getByRole('button', { name })

test.describe('stats au poids du corps', () => {
  test.skip(!account, 'Pas de compte de test — skip stats au poids du corps')

  test('tractions sans RPE : courbe, « Au moins », puis estimation après la réponse', async ({ page }) => {
    const mutations = await openExercise(page, PULL_UP_ID, structuredClone(UNKNOWN_EFFORT))

    await expect(chart(page)).toHaveAttribute('data-metric', 'maxReps')
    await expect(chart(page).locator('.recharts-line-dots circle')).toHaveCount(2)
    await expect(capacity(page)).toContainText('Au moins 12 reps')
    await expect(page.getByText('1RM estimé')).toHaveCount(0)

    await expect(capacity(page)).toContainText('Il te restait combien de reps après ta série de 12 ?')
    await capacity(page).getByRole('button', { name: '2', exact: true }).click()

    await expect(capacity(page)).toContainText('≈ 14 reps')
    await expect(capacity(page)).toContainText('Entre 13 et 17 · d’après 12 reps à RPE 8, 14 déc.')
    await expect(capacity(page).getByRole('group')).toHaveCount(0)
    await expect(page.getByTestId('chart-estimate-dot')).toHaveCount(1)
    expect(mutations.find(({ name }) => name === 'UpdateSetRpe')?.variables).toEqual({
      id: 'set-last-0',
      rpe: 8,
    })
  })

  test('« 4 et plus » garde le plancher et ne repose pas la question', async ({ page }) => {
    await openExercise(page, PULL_UP_ID, structuredClone(UNKNOWN_EFFORT))
    await capacity(page).getByRole('button', { name: '4 et plus' }).click()
    await expect(capacity(page).getByRole('group')).toHaveCount(0)
    await expect(capacity(page)).toContainText('Au moins 12 reps')
  })

  test('réponse refusée : la question reste, avec le message', async ({ page }) => {
    await openExercise(page, PULL_UP_ID, structuredClone(UNKNOWN_EFFORT))
    await page.route(NHOST_GRAPHQL_URL, (route) =>
      route.request().postData()?.includes('UpdateSetRpe')
        ? route.fulfill({ status: 500, body: 'erreur simulée' })
        : route.fallback(),
    )
    await capacity(page).getByRole('button', { name: '2', exact: true }).click()
    await expect(capacity(page).getByRole('alert')).toBeVisible({ timeout: 20_000 })
    await expect(capacity(page).getByRole('button', { name: '2', exact: true })).toBeEnabled()
    await expect(capacity(page)).toContainText('Au moins 12 reps')
  })

  test('tractions avec et sans lest : onglets, aucun 1RM, axe proportionnel au temps', async ({ page }) => {
    await openExercise(page, PULL_UP_ID, [
      workout(60, pullUps('a', { reps: 10 }, { reps: 8 })),
      workout(50, pullUps('b', { reps: 5, weight_kg: 10 }, { reps: 11 })),
      workout(5, pullUps('c', { reps: 5, weight_kg: 20, rpe: 10 }, { reps: 10 })),
    ])
    await expect(metricTab(page, 'Max de reps')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText(/1RM/)).toHaveCount(0)

    // 10 jours puis 45 jours d'écart : le second intervalle est 4,5 fois plus large.
    const xs = await chart(page)
      .locator('.recharts-line-dots')
      .first()
      .locator('circle')
      .evaluateAll((dots) => dots.map((dot) => Number(dot.getAttribute('cx'))))
    expect((xs[2]! - xs[1]!) / (xs[1]! - xs[0]!)).toBeCloseTo(4.5, 1)

    await metricTab(page, 'Lest max').click()
    await expect(chart(page)).toHaveAttribute('data-metric', 'addedLoad')
    await expect(page.getByTestId('exercise-comparison-card')).toContainText('+20 kg')
    await expect(page.getByText('5 × +20 kg').first()).toBeVisible()
    await expect(page.getByText(/1RM/)).toHaveCount(0)
  })

  test('le RPE s’active depuis la carte RPE de l’exercice', async ({ page }) => {
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
      if (/^\s*mutation\b/.test(query) || !query.includes('rpe_enabled')) return route.fallback()
      const response = await route.fetch()
      const body = (await response.text()).replace(/"rpe_enabled"\s*:\s*true/g, '"rpe_enabled":false')
      return route.fulfill({ response, body })
    })
    const mutations = await openExercise(page, PULL_UP_ID, structuredClone(UNKNOWN_EFFORT))
    await page.getByRole('button', { name: 'Activer le RPE' }).click()
    await expect(page.getByText('Suivi du RPE activé pour vos séances.')).toBeVisible()
    expect(mutations.some(({ variables }) => JSON.stringify(variables).includes('"rpe_enabled":true'))).toBe(true)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  })

  test('gainage : courbe et comparaison en durée, ni max de reps ni carte RPE', async ({ page }) => {
    await openExercise(page, PLANK_ID, [workout(70, planks('a', 45)), workout(5, planks('b', 75))])
    await expect(chart(page)).toHaveAttribute('data-metric', 'duration')
    await expect(page.getByTestId('exercise-comparison-card')).toContainText('1:15')
    await expect(page.getByTestId('exercise-comparison-card')).toContainText('+30 s')
    await expect(capacity(page)).toHaveCount(0)
    await expect(page.getByTestId('exercise-high-rpe-card')).toHaveCount(0)
  })

  test('tableau de bord : Reps, séries par semaine et carte musculaire remplie', async ({ page }) => {
    await mockAthlete(page, [workout(12, pullUps('a', { reps: 10 })), workout(5, pullUps('b', { reps: 12 }), pushUps('c', 20, 15))])
    await page.goto('/app/sessions?tab=stats')
    await dismissAccountDialogs(page)

    const weekly = page.getByTestId('weekly-stats-card')
    await expect(weekly.getByRole('button', { name: 'Séries' })).toHaveAttribute('aria-pressed', 'true', {
      timeout: 30_000,
    })
    await expect(page.getByText('total hors échauffement')).toBeVisible()
    await expect(page.getByText('57', { exact: true })).toBeVisible()
    await expect(page.locator('#stats-featured-exercises')).toContainText('20 reps')
    await expect(page.locator('#stats-featured-exercises')).not.toContainText('1RM')
    await weekly.getByRole('button', { name: 'Volume' }).click()
    await expect(weekly).toContainText('Charge externe × reps')
  })

  test('séance : ajouter du lest, le retirer des séries à faire, record de reps au récap', async ({ page }) => {
    const mutations = await mockAthlete(page, [workout(10, pullUps('a', { reps: 10 }, { reps: 5, weight_kg: 20 }))])
    // L'historique ouvre la base locale où s'écrit le brouillon.
    await page.goto('/app/sessions?tab=history')
    await dismissAccountDialogs(page)
    await expect(page.getByText('Poids du corps').first()).toBeVisible({ timeout: 30_000 })
    await writeActiveDraft(page, {
      id: 'current',
      title: 'Tractions',
      startedAt: daysAgo(0.02),
      sessionMode: 'circuit',
      defaultRestSeconds: 60,
      activeStepIndex: 0,
      lastCompletedStep: null,
      sourceTemplateId: null,
      exercises: [
        {
          lineKey: 'e2e-pull-up',
          exerciseId: PULL_UP_ID,
          exerciseName: 'Pull Up',
          exerciseNameFr: 'Traction',
          muscleGroup: 'back',
          equipment: 'bodyweight',
          trackingMode: null,
          defaultRestSeconds: 60,
          sets: [5, 12].map((reps, setIndex) => ({
            setIndex,
            setType: 'normal',
            weightKg: null,
            reps,
            // Effort connu : pas de tiroir RPE à la dernière série.
            rpe: 8,
            restSeconds: 60,
            completedAt: null,
          })),
        },
      ],
    })
    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    const added = (set: number) => page.getByRole('textbox', { name: `Lest (kg), série ${set}` })
    const menuItem = async (name: string) => {
      await page.getByRole('button', { name: 'Actions exercice' }).click()
      await page.getByRole('menuitem', { name }).click()
    }
    await expect(page.getByRole('button', { name: /^Valider la série 1/ })).toBeVisible()
    await expect(added(1)).toHaveCount(0)
    await menuItem('Ajouter du lest')
    await added(1).fill('12,5')
    await added(2).fill('10')
    await page.getByRole('button', { name: /^Valider la série 1/ }).click()
    await expect(page.getByRole('button', { name: /^Dévalider la série 1/ })).toBeVisible()
    await menuItem('Retirer le lest')
    await expect(added(1)).toHaveValue('12.5')
    await expect(added(2)).toHaveValue('')
    await page.getByRole('button', { name: /^Valider la série 2/ }).click()
    await expect(page.getByText('Terminé', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Terminer la séance' }).first().click()
    const dialog = page.getByRole('alertdialog')
    if (await dialog.waitFor({ timeout: 3_000 }).then(() => true, () => false)) {
      await dialog.getByRole('button', { name: 'Terminer' }).click()
    }
    const record = page.getByTestId('recap-tile-record')
    await expect(record).toBeVisible({ timeout: 45_000 })
    await expect(record).toContainText('12')
    await expect(record).toContainText('reps')

    const inserted = mutations.find(({ name }) => name === 'InsertWorkout')?.variables.object as {
      workout_exercises: { data: Array<{ sets: { data: Array<{ weight_kg: number | null; reps: number }> } }> }
    }
    expect(inserted.workout_exercises.data[0]!.sets.data).toMatchObject([
      { weight_kg: 12.5, reps: 5 },
      { weight_kg: null, reps: 12 },
    ])
  })

  test('compte gratuit : le panneau reste derrière l’écran Premium', async ({ page }) => {
    await openExercise(page, PULL_UP_ID, structuredClone(UNKNOWN_EFFORT), { premium: false })
    await expect(page.getByRole('link', { name: 'Passer en Premium' })).toBeVisible()
    // Le panneau reste derrière l'encart, flouté et non cliquable.
    const locked = await capacity(page).evaluate((node) => getComputedStyle(node).pointerEvents)
    expect(locked).toBe('none')
  })

  for (const colorMode of ['light', 'dark'] as const) {
    test(`rendu et accessibilité (${colorMode})`, async ({ page }, testInfo) => {
      await page.addInitScript((mode) => {
        localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: mode }))
      }, colorMode)
      await openExercise(page, PULL_UP_ID, [
        workout(40, pullUps('a', { reps: 9 })),
        workout(20, pullUps('b', { reps: 5, weight_kg: 10 }, { reps: 10, rpe: 8 })),
        workout(3, pullUps('c', { reps: 12, rpe: 8 }, { reps: 9 })),
      ])
      await expect(capacity(page)).toContainText('≈ 14 reps')
      await expect(page.getByTestId('chart-estimate-dot')).toHaveCount(2)
      await prepareStablePage(page)
      await expectNoAxeViolations(page)
      await testInfo.attach('page', {
        body: await page.screenshot({ fullPage: true }),
        contentType: 'image/png',
      })
    })
  }

  test('les requêtes de stats et de records sont acceptées par le serveur réel', async ({ page }) => {
    await blockGraphqlMutations(page)
    const response = page.waitForResponse(
      (candidate) => candidate.request().postData()?.includes('ListMyWorkoutsStatsPage') ?? false,
      { timeout: 45_000 },
    )
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions?tab=stats')
    const body = (await (await response).json()) as { errors?: unknown; data?: { workouts: unknown[] } }
    expect(body.errors).toBeUndefined()
    expect(Array.isArray(body.data?.workouts)).toBe(true)
  })
})
