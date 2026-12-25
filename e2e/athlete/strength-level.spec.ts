import fs from 'node:fs'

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

/**
 * SPEC-ATH-023 : niveau de force. Le compte de test vit sur la base de production :
 * séries, pesées et mesures sont simulées, toutes les mutations sont interceptées.
 */
const account = readLocalTestAccount()

const DAY_MS = 86_400_000
const daysAgo = (days: number) => new Date(E2E_FIXED_NOW.getTime() - days * DAY_MS).toISOString()
const SQUAT_ID = '00000000-0000-4000-8000-0000000000a1'

type Measurements = { sex: string | null; age: number | null; height_cm: number | null; waist_cm: number | null }

function strengthLine(name: string, weightKg: number, reps: number, days = 5) {
  return {
    id: `line-${name}-${weightKg}`,
    equipment: 'barbell',
    workout: { id: `workout-${name}`, started_at: daysAgo(days) },
    exercise: { id: SQUAT_ID, name, equipment: 'barbell', is_public: true, forked_from: null },
    sets: [{ id: `set-${name}-${weightKg}`, weight_kg: weightKg, reps, set_type: 'normal' }],
  }
}

const THREE_LIFTS = [
  strengthLine('Squat', 120, 5),
  strengthLine('Bench Press', 125, 1),
  strengthLine('Deadlift', 180, 3),
]

type Scenario = {
  lines?: ReturnType<typeof strengthLine>[]
  measurements?: Measurements | null
  weightKg?: number | null
  failSets?: () => boolean
}

const STATS_WORKOUT = {
  id: 'workout-Squat',
  title: 'Force',
  started_at: daysAgo(5),
  ended_at: daysAgo(4.95),
  share_token: null,
  workout_template_id: null,
  workout_exercises: [
    {
      id: 'stats-line',
      equipment: 'barbell',
      tracking_mode: 'weighted',
      exercise: { id: SQUAT_ID, name: 'Squat', name_fr: 'Squat', muscle_group: 'legs', equipment: 'barbell' },
      sets: [{ set_index: 0, weight_kg: 120, reps: 5, set_type: 'normal', rpe: null }],
    },
  ],
}

/** Athlète gratuit ; les écritures du scénario se retrouvent dans les lectures suivantes. */
async function openStats(page: Page, scenario: Scenario = {}): Promise<CapturedMutation[]> {
  let measurements: Measurements | null =
    scenario.measurements === undefined
      ? { sex: 'male', age: 30, height_cm: 180, waist_cm: 84 }
      : scenario.measurements
  const weightKg = scenario.weightKg === undefined ? 80 : scenario.weightKg
  let weighIns = weightKg == null ? [] : [weighIn(weightKg, 5)]

  function weighIn(kg: number, days: number) {
    return { id: `w-${kg}`, user_id: 'me', weight_kg: kg, logged_at: daysAgo(days), source: 'manual' }
  }

  const mutations = await blockGraphqlMutations(page, ({ name, variables }) => {
    const object = variables.object as Record<string, unknown> | undefined
    if (name === 'UpsertUserMeasurements') {
      measurements = object as Measurements
      return { insert_user_measurements_one: { user_id: 'me', ...measurements } }
    }
    if (name === 'InsertWeightEntry') {
      const entry = weighIn(object!.weight_kg as number, 0)
      weighIns = [...weighIns, entry]
      return { insert_weight_entries_one: entry }
    }
    return undefined
  })
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    const reply = (data: Record<string, unknown>) => route.fulfill({ json: { data } })
    switch (query.match(/(?:query|mutation)\s+(\w+)/)?.[1]) {
      case 'GetMySubscription':
        return reply({ subscriptions: [] })
      case 'ReconcileMySubscription':
        return reply({ reconcile_my_subscription: [] })
      case 'StrengthLevelSets':
        return scenario.failSets?.()
          ? route.fulfill({ status: 500, body: 'erreur simulée' })
          : reply({ workout_exercises: scenario.lines ?? THREE_LIFTS })
      case 'GetUserMeasurements':
        return reply({ user_measurements_by_pk: measurements && { user_id: 'me', ...measurements } })
      case 'ListWeightEntries':
        return reply({ weight_entries: weighIns })
      case 'GetMyLastCompletedWorkout':
      case 'ListMyWorkoutsStatsPage':
        return reply({ workouts: [STATS_WORKOUT] })
      default:
        return route.fallback()
    }
  })
  await freezeClock(page)
  await loginWithLocalAccount(page, account!)
  await page.goto('/app/sessions?tab=stats')
  await dismissAccountDialogs(page)
  await expect(page.getByTestId('strength-level-card')).toBeVisible({ timeout: 30_000 })
  return mutations
}

const card = (page: Page) => page.getByTestId('strength-level-card')

test.describe('niveau de force', () => {
  test.skip(!account, 'Pas de compte de test — skip niveau de force')

  test('compte gratuit : trois niveaux et le total, hors du bloc Premium', async ({ page }) => {
    await openStats(page)

    await expect(page.getByTestId('strength-row-squat')).toContainText('Intermédiaire')
    await expect(page.getByTestId('strength-row-squat')).toContainText('120 kg × 5, 12 déc.')
    await expect(page.getByTestId('strength-row-bench')).toContainText('Expert')
    await expect(page.getByTestId('strength-row-bench')).toContainText('1RM réalisé : 125 kg')
    await expect(page.getByTestId('strength-row-bench')).toContainText('des compétiteurs de votre gabarit')
    await expect(page.getByTestId('strength-row-deadlift')).toContainText('1RM estimé : 198 kg')
    await expect(page.getByTestId('strength-row-total')).toContainText('463 kg')
    await expect(card(page)).toContainText('Repères : hommes, 80 kg')
    // Compte bien gratuit : le reste de la page est verrouillé, pas ce bloc.
    await expect(page.getByRole('link', { name: 'Passer en Premium' })).toBeVisible()
    await expect(card(page).getByRole('button', { name: 'Partager mon niveau' })).toBeEnabled()
  })

  test('sexe et poids manquants : saisie rapide sans effacer les autres mesures', async ({ page }) => {
    const mutations = await openStats(page, {
      measurements: { sex: null, age: 31, height_cm: 168, waist_cm: 74 },
      weightKg: null,
    })
    await expect(page.getByTestId('strength-row-squat')).toContainText('1RM estimé : 140 kg')
    await expect(page.getByTestId('strength-segments')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Partager mon niveau' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Compléter pour voir mon niveau' }).click()
    const drawer = page.getByTestId('strength-profile-drawer')
    await expect(drawer.getByRole('radio', { checked: true })).toHaveCount(0)
    await drawer.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(drawer.getByRole('alert')).toHaveText('Choisissez un tableau de référence.')
    await drawer.getByRole('radio', { name: 'Femmes' }).click()
    await drawer.getByLabel('Poids actuel (kg)').fill('62,5')
    await drawer.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(drawer).toBeHidden()
    await expect(page.getByTestId('strength-row-squat')).toContainText('Expert')
    await expect(card(page)).toContainText('Repères : femmes, 62,5 kg')
    expect(mutations.find(({ name }) => name === 'UpsertUserMeasurements')?.variables.object).toEqual({
      sex: 'female',
      age: 31,
      height_cm: 168,
      waist_cm: 74,
    })
    expect(mutations.find(({ name }) => name === 'InsertWeightEntry')?.variables.object).toEqual({
      weight_kg: 62.5,
      source: 'manual',
    })
  })

  test('partage : Charges puis Classement, PNG 1080 × 1920, sans lien public', async ({ page }) => {
    // Chromium peut exposer `navigator.share` : on teste ici le téléchargement en repli.
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }))
    const mutations = await openStats(page)
    await card(page).getByRole('button', { name: 'Partager mon niveau' }).click()

    const story = page.getByTestId('strength-story')
    await expect(story).toContainText('125 kg')
    await expect(story).not.toContainText('%')
    await expect(story).toHaveScreenshot('story-force-charges.png')

    await page.getByRole('tab', { name: 'Classement' }).click()
    await expect(story).toContainText('Plus fort que 52 % des compétiteurs')
    await expect(story).not.toContainText('kg')
    await expect(story).toHaveScreenshot('story-force-classement.png')

    const downloaded = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Partager l\'image' }).click()
    const download = await downloaded
    expect(download.suggestedFilename()).toBe('rcoach-niveau-force.png')
    const png = fs.readFileSync(await download.path())
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920])
    await expect(page.getByText('Image enregistrée.')).toBeVisible()
    expect(mutations.map(({ name }) => name).filter((name) => /share/i.test(name))).toEqual([])
  })

  test('image : quatre tuiles classées tiennent dans la story', async ({ page }) => {
    await openStats(page, {
      lines: [strengthLine('Squat', 200, 1), strengthLine('Bench Press', 130, 1), strengthLine('Deadlift', 260, 1)],
    })
    await card(page).getByRole('button', { name: 'Partager mon niveau' }).click()
    await page.getByRole('tab', { name: 'Classement' }).click()
    const story = page.getByTestId('strength-story')
    await expect(story.getByText(/des compétiteurs$/)).toHaveCount(4)
    expect(await story.evaluate((node) => node.scrollHeight)).toBeLessThanOrEqual(640)
  })

  test('partage annulé : ni succès ni erreur', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true })
      Object.defineProperty(navigator, 'share', {
        value: async (data: ShareData) => {
          Object.assign(window, { sharedFile: data.files?.[0]?.name })
          throw new DOMException('Share canceled', 'AbortError')
        },
      })
    })
    await openStats(page)
    await card(page).getByRole('button', { name: 'Partager mon niveau' }).click()
    const share = page.getByRole('button', { name: 'Partager l\'image' })
    await share.click()
    await expect
      .poll(() => page.evaluate(() => (window as { sharedFile?: string }).sharedFile))
      .toBe('rcoach-niveau-force.png')
    await expect(share).toBeEnabled()
    await expect(page.locator('[data-slot="feedback-message"]')).toHaveCount(0)
  })

  test('aucune série valide', async ({ page }) => {
    await openStats(page, { lines: [] })
    await expect(card(page)).toContainText('Enregistrez une série de 1 à 10 répétitions à la barre')
    await expect(page.getByRole('button', { name: 'Partager mon niveau' })).toHaveCount(0)
  })

  test('série erronée : signalée avec un lien vers la séance', async ({ page }) => {
    await openStats(page, { lines: [strengthLine('Bench Press', 300, 1), strengthLine('Bench Press', 80, 5)] })
    await expect(card(page)).toContainText('Une série semble erronée : 300 kg × 1, 12 déc.')
    await expect(page.getByTestId('strength-row-bench')).toContainText('80 kg × 5')
    await expect(page.getByTestId('strength-row-squat')).toContainText('Pas encore de série')
    await expect(card(page).getByRole('link', { name: 'Voir la séance' })).toHaveAttribute(
      'href',
      '/app/workouts/workout-Bench%20Press',
    )
  })

  test('erreur réseau : « Réessayer », le reste de la page fonctionne', async ({ page }) => {
    let failing = true
    await openStats(page, { failSets: () => failing })
    await expect(card(page).getByRole('alert')).toHaveText('Impossible de charger votre niveau de force.', {
      timeout: 20_000,
    })
    await expect(page.getByRole('heading', { name: 'Entraînement par semaine' })).toBeVisible()
    failing = false
    await card(page).getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByTestId('strength-row-squat')).toContainText('Intermédiaire')
  })

  test('moins de 18 ans : ni niveau ni partage', async ({ page }) => {
    await openStats(page, { measurements: { sex: 'male', age: 17, height_cm: 180, waist_cm: 80 } })
    await expect(card(page)).toContainText('Le niveau de force est disponible à partir de 18 ans.')
    await expect(page.getByTestId('strength-segments')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Partager mon niveau' })).toHaveCount(0)
  })

  test('page d’un exercice : même résultat, variante nommée, autres exercices sans niveau', async ({ page }) => {
    const otherId = SQUAT_ID.replace(/1$/, '2')
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
      if (!/query ListAllExercises\b/.test(query)) return route.fallback()
      const base = { muscle_group: 'legs', equipment: 'barbell', is_public: true, forked_from_id: null }
      return route.fulfill({
        json: {
          data: {
            exercises: [
              { ...base, id: SQUAT_ID, name: 'Squat', name_fr: 'Squat' },
              { ...base, id: otherId, name: 'Front Squat', name_fr: 'Squat avant' },
            ],
          },
        },
      })
    })
    const variant = strengthLine('Full Squat', 130, 5)
    await openStats(page, { lines: [strengthLine('Squat', 120, 5), variant] })
    const shown = await page.getByTestId('strength-row-squat').innerText()

    await page.goto(`/app/stats/exercises/${SQUAT_ID}?period=3m`)
    const row = page.getByTestId('strength-row-squat')
    await expect(row).toHaveText(shown.replace(/\s*\n\s*/g, ''), { useInnerText: false })
    await expect(row).toContainText('· 130 kg × 5')
    await expect(page.getByTestId('strength-row-bench')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Partager mon niveau' })).toHaveCount(0)

    await page.goto(`/app/stats/exercises/${otherId}?period=3m`)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(card(page)).toHaveCount(0)
  })

  for (const colorMode of ['light', 'dark'] as const) {
    test(`rendu et accessibilité (${colorMode})`, async ({ page }) => {
      await page.addInitScript((mode) => {
        localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: mode }))
      }, colorMode)
      // Assez haut pour que la barre de navigation ne recouvre pas le bloc.
      await page.setViewportSize({ width: page.viewportSize()!.width, height: 1400 })
      await openStats(page)
      await expect(page.getByTestId('strength-row-total')).toBeVisible()
      await prepareStablePage(page)
      await expect(card(page)).toHaveScreenshot(`niveau-de-force-${colorMode}.png`)
      // Le bloc seul : dessous, l'aperçu Premium flouté est volontairement peu contrasté.
      await expectNoAxeViolations(page, [], '[data-testid="strength-level-card"]')

      await card(page).getByRole('button', { name: 'Partager mon niveau' }).click()
      await expect(page.getByRole('button', { name: 'Partager l\'image' })).toBeEnabled()
      await prepareStablePage(page)
      await expectNoAxeViolations(page, [], '[data-slot="drawer-content"]')
    })
  }

  test('la requête des séries est acceptée par le serveur réel', async ({ page }) => {
    await blockGraphqlMutations(page)
    const response = page.waitForResponse(
      (candidate) => candidate.request().postData()?.includes('StrengthLevelSets') ?? false,
      { timeout: 45_000 },
    )
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions?tab=stats')
    const body = (await (await response).json()) as { errors?: unknown; data?: { workout_exercises: unknown[] } }
    expect(body.errors).toBeUndefined()
    expect(Array.isArray(body.data?.workout_exercises)).toBe(true)
  })
})
