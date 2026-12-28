import fs from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { blockGraphqlMutations, type CapturedMutation } from '../helpers/graphql-guard'
import {
  dismissAccountDialogs,
  freezeClock,
  NHOST_GRAPHQL_URL,
  prepareStablePage,
} from '../helpers/stable'

/**
 * SPEC-ATH-025 : récap de la semaine. Le compte de test vit sur la base de production :
 * séances, repas et pesées sont simulés, toutes les mutations sont interceptées.
 * Horloge figée au jeudi 17 décembre 2026 : semaine en cours du 14, semaine dernière du 7.
 */
const account = readLocalTestAccount()

const LAST_WEEK = '2026-12-07'
const at = (day: string, time = '18:00') => new Date(`${day}T${time}:00`).toISOString()

type MockSet = { reps: number; kg?: number }

function mockLine(name: string, nameFr: string, equipment: string, muscle: string, sets: MockSet[]) {
  return {
    id: `line-${name}-${equipment}-${sets.map(({ kg, reps }) => `${kg}x${reps}`).join()}`,
    equipment,
    tracking_mode: equipment === 'bodyweight' ? 'bodyweight' : 'weighted',
    exercise: {
      id: `00000000-0000-4000-8000-${String(name.length).padStart(12, '0')}`,
      name, name_fr: nameFr, muscle_group: muscle, secondary_muscle_groups: [],
      equipment, is_public: true, forked_from: null,
    },
    sets: sets.map(({ reps, kg }, index) => ({
      id: `${name}-${index}`, set_index: index, weight_kg: kg ?? null, reps, set_type: 'normal',
      rpe: null, duration_seconds: null, distance_km: null,
    })),
  }
}

const squat = (kg: number) => mockLine('Squat', 'Squat', 'barbell', 'legs', [{ reps: 5, kg }, { reps: 5, kg }])
const bench = (kg: number, equipment = 'barbell') =>
  mockLine('Bench Press', 'Développé couché', equipment, 'chest', [{ reps: 5, kg }])
const pullUp = (reps: number) => mockLine('Pull Up', 'Tractions', 'bodyweight', 'back', [{ reps }])
const row = (kg: number) => mockLine('Barbell Row Pendlay', 'Rowing Pendlay buste penché', 'barbell', 'back', [{ reps: 8, kg }])

function mockWorkout(day: string, minutes: number, lines: ReturnType<typeof mockLine>[], time = '18:00') {
  const start = at(day, time)
  return {
    id: `workout-${day}-${time}`,
    title: 'Séance confidentielle',
    started_at: start,
    ended_at: new Date(Date.parse(start) + minutes * 60_000).toISOString(),
    workout_exercises: lines,
  }
}

/** Avant le 7 décembre : ce que les records doivent battre. */
const HISTORY = [mockWorkout('2026-12-01', 60, [squat(100), bench(80), pullUp(10), row(60)])]
const WORKOUTS = [
  ...HISTORY,
  mockWorkout('2026-12-07', 62, [squat(105), bench(82.5)]),
  mockWorkout('2026-12-09', 55, [pullUp(12), row(65)]),
  mockWorkout('2026-12-11', 70, [squat(107.5), bench(30, 'dumbbell')]),
  mockWorkout('2026-12-11', 45, [row(62.5)], '07:30'),
  mockWorkout('2026-12-13', 70, [bench(85)], '22:50'),
]

const mockMeals = (days: string[]) =>
  days.flatMap((logged_date) => [
    { logged_date, calories: 1400, protein_g: 80 },
    { logged_date, calories: 945, protein_g: 72 },
  ])
const MEALS = mockMeals(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13'])
const WEIGHTS = [
  { id: 'w2', user_id: 'me', weight_kg: 79.6, logged_at: at('2026-12-12', '08:00'), source: 'manual' },
  { id: 'w1', user_id: 'me', weight_kg: 80.4, logged_at: at('2026-12-03', '08:00'), source: 'manual' },
]

type Scenario = {
  workouts?: ReturnType<typeof mockWorkout>[]
  meals?: ReturnType<typeof mockMeals>
  weights?: typeof WEIGHTS
  dietConfigured?: boolean
  now?: Date
  fail?: (operation: string) => boolean
}

type Session = { mutations: CapturedMutation[]; operations: { name: string; variables: Record<string, unknown> }[] }

/** Athlète gratuit ; les lectures simulées respectent les bornes demandées par l'app. */
async function login(page: Page, scenario: Scenario = {}): Promise<Session> {
  const { workouts = WORKOUTS, meals = MEALS, weights = WEIGHTS, dietConfigured = true } = scenario
  const operations: Session['operations'] = []
  const mutations = await blockGraphqlMutations(page)
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = (route.request().postDataJSON() ?? {}) as { query?: string; variables?: Record<string, unknown> }
    const name = body.query?.match(/(?:query|mutation)\s+(\w+)/)?.[1] ?? ''
    const variables = body.variables ?? {}
    operations.push({ name, variables })
    if (scenario.fail?.(name)) return route.fulfill({ status: 500, body: 'erreur simulée' })
    const reply = (data: Record<string, unknown>) => route.fulfill({ json: { data } })
    const between = (start: unknown, end: unknown) =>
      workouts.filter(
        ({ started_at }) =>
          Date.parse(started_at) >= Date.parse(String(start)) && Date.parse(started_at) < Date.parse(String(end)),
      )
    const mealsBetween = meals.filter(
      ({ logged_date }) => logged_date >= String(variables.from) && logged_date <= String(variables.to),
    )
    switch (name) {
      case 'GetMySubscription':
        return reply({ subscriptions: [] })
      case 'ReconcileMySubscription':
        return reply({ reconcile_my_subscription: [] })
      case 'WeekRecapWorkouts':
        return reply({ workouts: between(variables.start, variables.end) })
      case 'ExerciseRecordHistory':
        return reply({ workouts: between(0, variables.before) })
      case 'WeekRecapMeals':
        return reply({ meal_log_entries: mealsBetween })
      case 'WeekRecapActivity':
        return reply({
          workouts: between(variables.start, variables.end).slice(0, 1).map(({ id }) => ({ id })),
          meal_log_entries: mealsBetween.slice(0, 1).map(() => ({ id: 'meal' })),
        })
      case 'ListWeightEntries':
        return reply({ weight_entries: weights })
      case 'GetNutritionSettings':
        return reply({
          nutrition_settings_by_pk: dietConfigured
            ? {
                user_id: 'me', daily_calorie_target: 2400, carbs_pct: 45, protein_pct: 30, fat_pct: 25,
                breakfast_pct: 25, lunch_pct: 35, snack_pct: 10, dinner_pct: 30, activity_level: 'moderate',
                calorie_adjustment: 0, tdee_calculated: 2400, onboarded_at: at('2026-11-01'),
                created_at: at('2026-11-01'), updated_at: at('2026-11-01'),
              }
            : null,
        })
      default:
        return route.fallback()
    }
  })
  await freezeClock(page, scenario.now)
  await loginWithLocalAccount(page, account!)
  return { mutations, operations }
}

async function openRecap(page: Page, week: string | null, scenario: Scenario = {}) {
  const session = await login(page, scenario)
  await page.goto(`/app/week-recap${week ? `?week=${week}` : ''}`)
  await dismissAccountDialogs(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Ma semaine' })).toBeVisible({ timeout: 30_000 })
  return session
}

const block = (page: Page, name: string) => page.getByTestId(`week-recap-${name}`)
const shareButton = (page: Page) => page.getByRole('button', { name: 'Partager ma semaine' })

test.describe('récap de la semaine', () => {
  test.skip(!account, 'Pas de compte de test — skip récap de la semaine')

  test('accueil un lundi : la carte ouvre la semaine dernière et ne revient pas', async ({ page }) => {
    await login(page, { now: new Date('2026-12-14T09:00:00') })
    await page.goto('/app')
    await dismissAccountDialogs(page)
    const card = page.getByTestId('home-week-recap')
    await expect(card).toContainText('Votre semaine est prête', { timeout: 30_000 })
    await expect(card).toContainText('7 – 13 déc. 2026')

    await card.getByRole('link', { name: 'Voir ma semaine' }).click()
    await expect(page).toHaveURL(new RegExp(`/app/week-recap\\?week=${LAST_WEEK}`))
    await expect(block(page, 'training')).toContainText('5 séances')

    await page.goto('/app')
    await expect(page.getByRole('heading', { name: /Diète aujourd/ })).toBeVisible({ timeout: 30_000 })
    await expect(card).toHaveCount(0)
  })

  test('accueil un mercredi : « Fermer » masque la carte', async ({ page }) => {
    await login(page, { now: new Date('2026-12-16T09:00:00') })
    await page.goto('/app')
    await dismissAccountDialogs(page)
    const card = page.getByTestId('home-week-recap')
    await card.getByRole('button', { name: 'Fermer' }).click({ timeout: 30_000 })
    await expect(card).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { name: /Diète aujourd/ })).toBeVisible({ timeout: 30_000 })
    await expect(card).toHaveCount(0)
  })

  test('accueil un jeudi : ni carte ni requête', async ({ page }) => {
    const { operations } = await login(page)
    await page.goto('/app')
    await expect(page.getByRole('heading', { name: /Diète aujourd/ })).toBeVisible({ timeout: 30_000 })
    await expect.poll(() => operations.map(({ name }) => name)).toContain('GetNutritionSettings')
    await expect(page.getByTestId('home-week-recap')).toHaveCount(0)
    expect(operations.map(({ name }) => name)).not.toContain('WeekRecapActivity')
  })

  test('compte gratuit : semaine complète', async ({ page }) => {
    await openRecap(page, '2026-12-10')
    await expect(page.getByText('7 – 13 déc. 2026')).toBeVisible()

    const training = block(page, 'training')
    // 62 + 55 + 70 + 45 + 70 min ; la séance du dimanche 22 h 50 compte le dimanche.
    await expect(training).toContainText('5 séances')
    await expect(training).toContainText('5 h 02')
    await expect(training.getByRole('listitem')).toHaveCount(7)
    await expect(training).toContainText('vendredi : 2 séances')
    await expect(training).toContainText('dimanche : 1 séance')
    await expect(training).toContainText('sur la semaine d’avant')

    const records = block(page, 'records')
    await expect(records.getByRole('heading')).toHaveText('4 nouveaux records')
    await expect(records).toContainText('Squat107,5 kg × 5+7,5 kg')
    // Barre et haltères la même semaine : l'équipement lève l'ambiguïté ; la première fois aux haltères ne compte pas.
    await expect(records).toContainText('Développé couché · Barre85 kg × 5+5 kg')
    await expect(records).not.toContainText('Haltères')
    await expect(records).toContainText('Tractions12 reps+2 reps')

    await expect(block(page, 'muscles')).toContainText('Dos')
    await expect(block(page, 'nutrition')).toContainText('6 jours suivis sur 7')
    await expect(block(page, 'nutrition')).toContainText('2 345 kcal')
    await expect(block(page, 'nutrition')).toContainText('152 g')
    await expect(block(page, 'nutrition')).toContainText('Objectif actuel : 2 400 kcal')
    await expect(block(page, 'weight')).toContainText('79,6 kg')
    await expect(block(page, 'weight')).toContainText('−0,8 kg depuis le 3 déc.')
    await expect(page.getByText('Le poids et les calories n’apparaissent jamais sur l’image.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Séances', exact: true })).toHaveAttribute('aria-current', 'page')
  })

  test('navigation : 3 semaines passées, puis Premium sans aucune requête', async ({ page }) => {
    await login(page)
    await page.goto('/app/sessions?tab=stats')
    await dismissAccountDialogs(page)
    await page.goto('/app/week-recap?week=n-importe-quoi')
    const next = page.getByRole('button', { name: 'Semaine suivante' })
    const previous = page.getByRole('button', { name: 'Semaine précédente' })
    await expect(page.getByText('Semaine en cours')).toBeVisible({ timeout: 30_000 })
    await expect(next).toBeDisabled()

    for (const label of ['7 – 13 déc. 2026', '30 nov. – 6 déc. 2026', '23 – 29 nov. 2026']) {
      // Le libellé change avant le départ des requêtes : les attendre, sinon elles sont comptées ci-dessous.
      const loaded = Promise.all(
        ['WeekRecapWorkouts', 'WeekRecapMeals'].map((operation) =>
          page.waitForRequest((request) => (request.postData() ?? '').includes(`query ${operation}(`)),
        ),
      )
      await previous.click()
      await expect(page.getByText(label)).toBeVisible()
      await loaded
      await expect(page.getByRole('link', { name: 'Découvrir Premium' })).toHaveCount(0)
    }
    const asked: unknown[] = []
    page.on('request', (request) => {
      const body = request.postData() ?? ''
      if (/WeekRecap(Workouts|Meals)/.test(body)) asked.push(body)
    })
    await previous.click()
    await expect(page.getByText('16 – 22 nov. 2026')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Découvrir Premium' })).toBeVisible()
    await expect(shareButton(page)).toHaveCount(0)
    expect(asked).toEqual([])

    await next.click()
    await expect(page.getByText('23 – 29 nov. 2026')).toBeVisible()
    // Changer de semaine n'empile pas d'historique : retour quitte l'écran.
    await page.goBack()
    await expect(page).toHaveURL(/\/app\/sessions\?tab=stats/)
    await page.getByRole('link', { name: 'Voir ma semaine' }).click()
    await expect(page.getByText('Semaine en cours')).toBeVisible()
  })

  test('partage : deux onglets, PNG 1080 × 1920, aucune mutation', async ({ page }) => {
    // Chromium peut exposer `navigator.share` : on teste ici le téléchargement en repli.
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }))
    const { mutations } = await openRecap(page, LAST_WEEK)
    await shareButton(page).click()

    const story = page.getByTestId('week-story')
    await expect(story).toContainText('4 nouveaux records')
    await expect(story).toContainText('Muscles les plus travaillés')
    await expect(story).not.toContainText(/kcal|protéines|79,6|confidentielle|objectif/i)
    await expect(story).toHaveScreenshot('story-semaine-seances.png')
    expect(await story.evaluate((node) => node.scrollHeight)).toBeLessThanOrEqual(640)

    await page.getByRole('tab', { name: 'Avec l’alimentation' }).click()
    await expect(story).toContainText('6 jours suivis sur 7 · 152 g de protéines/j')
    await expect(story).not.toContainText(/kcal|2.?345|79,6|confidentielle|objectif/i)
    await expect(story).toHaveScreenshot('story-semaine-alimentation.png')
    expect(await story.evaluate((node) => node.scrollHeight)).toBeLessThanOrEqual(640)

    const before = mutations.length
    const downloaded = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Partager l\'image' }).click()
    const download = await downloaded
    expect(download.suggestedFilename()).toBe('rcoach-semaine.png')
    const png = fs.readFileSync(await download.path())
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920])
    await expect(page.getByText('Image enregistrée.')).toBeVisible()
    expect(mutations.slice(before)).toEqual([])

    // Le choix de l'alimentation ne vaut que pour ce partage.
    await page.keyboard.press('Escape')
    await expect(story).toHaveCount(0)
    await shareButton(page).click()
    await expect(page.getByRole('tab', { name: 'Séances', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(story).not.toContainText('protéines')
  })

  test('partage annulé : ni succès ni erreur', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true })
      Object.defineProperty(navigator, 'share', {
        value: async (data: ShareData) => {
          Object.assign(window, { shared: { file: data.files?.[0]?.name, title: data.title, text: data.text } })
          throw new DOMException('Share canceled', 'AbortError')
        },
      })
    })
    await openRecap(page, LAST_WEEK)
    await shareButton(page).click()
    const share = page.getByRole('button', { name: 'Partager l\'image' })
    await share.click()
    await expect.poll(() => page.evaluate(() => (window as { shared?: unknown }).shared)).toEqual({
      file: 'rcoach-semaine.png',
      title: 'Ma semaine',
      text: 'Ma semaine d’entraînement sur RCoach. Et la tienne ? https://rcoach.fr',
    })
    await expect(share).toBeEnabled()
    await expect(page.locator('[data-slot="feedback-message"]')).toHaveCount(0)
  })

  test('semaine en cours : annoncée sur l’image, alimentation refusée avec 2 jours', async ({ page }) => {
    await openRecap(page, null, {
      workouts: [...WORKOUTS, mockWorkout('2026-12-15', 40, [pullUp(8)])],
      meals: mockMeals(['2026-12-15', '2026-12-17']),
      weights: [],
    })
    await expect(block(page, 'nutrition')).toContainText('sans la journée en cours')
    await expect(block(page, 'weight')).toHaveCount(0)
    await expect(block(page, 'training')).not.toContainText('semaine d’avant')
    await expect(block(page, 'records')).toContainText('Pas de nouveau record')
    await shareButton(page).click()
    await expect(page.getByTestId('week-story')).toContainText('Ma semaine en cours')
    await expect(page.getByRole('tab', { name: 'Avec l’alimentation' })).toBeDisabled()
    await expect(page.getByText('à partir de 3 jours de repas suivis')).toBeVisible()
  })

  test('semaine vide : pas de zéros, une séance à démarrer', async ({ page }) => {
    await openRecap(page, null, { workouts: [], meals: [], weights: [] })
    await expect(block(page, 'empty')).toContainText('Aucune activité cette semaine')
    await expect(page.getByRole('link', { name: 'Démarrer une séance' })).toBeVisible()
    await expect(shareButton(page)).toHaveCount(0)

    await page.getByRole('button', { name: 'Semaine précédente' }).click()
    await expect(block(page, 'empty')).toContainText('Aucune activité cette semaine')
    await expect(page.getByRole('link', { name: 'Démarrer une séance' })).toHaveCount(0)
  })

  test('repas sans séance, diète non configurée : moyennes sans objectif, pas de partage', async ({ page }) => {
    await openRecap(page, LAST_WEEK, { workouts: [], dietConfigured: false })
    await expect(block(page, 'nutrition')).toContainText('2 345 kcal')
    await expect(block(page, 'nutrition')).not.toContainText('Objectif')
    await expect(block(page, 'weight')).toContainText('79,6 kg')
    await expect(shareButton(page)).toBeDisabled()
    await expect(page.getByText('Terminez une séance pour partager votre semaine.')).toBeVisible()
  })

  test('séances en erreur : « Réessayer », pas de partage', async ({ page }) => {
    let failing = true
    await openRecap(page, LAST_WEEK, { fail: (name) => failing && name === 'WeekRecapWorkouts' })
    await expect(block(page, 'training').getByRole('alert')).toHaveText('Impossible de charger vos séances.', {
      timeout: 20_000,
    })
    await expect(shareButton(page)).toHaveCount(0)
    await expect(block(page, 'nutrition')).toContainText('2 345 kcal')
    failing = false
    await block(page, 'training').getByRole('button', { name: 'Réessayer' }).click()
    await expect(block(page, 'training')).toContainText('5 séances')
    await expect(shareButton(page)).toBeEnabled()
  })

  test('records et repas en erreur : image partageable, sans records ni alimentation', async ({ page }) => {
    await openRecap(page, LAST_WEEK, { fail: (name) => /^(ExerciseRecordHistory|WeekRecapMeals)$/.test(name) })
    await expect(block(page, 'records').getByRole('alert')).toHaveText('Records indisponibles.', { timeout: 20_000 })
    await expect(block(page, 'nutrition').getByRole('alert')).toHaveText('Impossible de charger vos repas.', {
      timeout: 20_000,
    })
    await shareButton(page).click()
    const story = page.getByTestId('week-story')
    await expect(story).toContainText('5 séances')
    await expect(story).not.toContainText('record')
    await expect(page.getByRole('tab', { name: 'Avec l’alimentation' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Partager l\'image' })).toBeEnabled()
  })

  test('hors ligne : erreur et « Réessayer », jamais un chargement sans fin', async ({ page }) => {
    await openRecap(page, null)
    await expect(block(page, 'empty')).toBeVisible()
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
      window.dispatchEvent(new Event('offline'))
    })
    await page.getByRole('button', { name: 'Semaine précédente' }).click()
    await expect(block(page, 'training').getByRole('alert')).toHaveText('Impossible de charger vos séances.')
    await expect(shareButton(page)).toHaveCount(0)
  })

  for (const colorMode of ['light', 'dark'] as const) {
    test(`rendu et accessibilité (${colorMode})`, async ({ page }) => {
      await page.addInitScript((mode) => {
        localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: mode }))
      }, colorMode)
      // Assez haut pour que la barre de navigation ne recouvre pas les blocs.
      await page.setViewportSize({ width: page.viewportSize()!.width, height: 1700 })
      await openRecap(page, LAST_WEEK)
      await expect(shareButton(page)).toBeEnabled()
      await expect(block(page, 'weight')).toContainText('79,6 kg')
      await prepareStablePage(page)
      // Sans l'en-tête de l'app, qui dépend du compte.
      await expect(page.getByTestId('week-recap-page')).toHaveScreenshot(`semaine-${colorMode}.png`)
      await expectNoAxeViolations(page)

      await shareButton(page).click()
      await expect(page.getByRole('button', { name: 'Partager l\'image' })).toBeEnabled()
      await prepareStablePage(page)
      await expectNoAxeViolations(page, [], '[data-slot="drawer-content"]')
    })
  }

  test('les trois requêtes sont acceptées par le serveur réel', async ({ page }) => {
    await blockGraphqlMutations(page)
    const bodies = new Map<string, { errors?: unknown; data?: unknown }>()
    page.on('response', async (response) => {
      const name = response.request().postData()?.match(/query (WeekRecap\w+)/)?.[1]
      if (name) bodies.set(name, (await response.json().catch(() => ({ errors: 'illisible' }))) as object)
    })
    await freezeClock(page, new Date('2026-12-14T09:00:00'))
    await loginWithLocalAccount(page, account!)
    await page.goto('/app')
    await expect.poll(() => bodies.has('WeekRecapActivity'), { timeout: 45_000 }).toBe(true)
    await page.goto(`/app/week-recap?week=${LAST_WEEK}`)
    await expect.poll(() => [...bodies.keys()].sort(), { timeout: 45_000 }).toEqual([
      'WeekRecapActivity', 'WeekRecapMeals', 'WeekRecapWorkouts',
    ])
    for (const [name, body] of bodies) {
      expect(body.errors, name).toBeUndefined()
      expect(body.data, name).toBeTruthy()
    }
  })
})
