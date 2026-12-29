import { expect, test, type Page } from '@playwright/test'
import { addDays, startOfWeek, subWeeks } from 'date-fns'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount, userIdFromAuthorization } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * SPEC-COACH-010 — page « Bilans de la semaine ». Relations, tableau de bord et bilans
 * simulés ; toute mutation est interceptée (aucune écriture réelle).
 */
const coachAccount = readLocalCoachTestAccount()

const LEA = '00000000-0000-4000-8000-0000000000d1'
const BRUNO = '00000000-0000-4000-8000-0000000000d2'
const CHLOE = '00000000-0000-4000-8000-0000000000d3'
const DAY_MS = 86_400_000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()

/** Lundi (local) de la semaine écoulée : semaine affichée par défaut. */
const LAST_MONDAY = subWeeks(startOfWeek(new Date(), { weekStartsOn: 1 }), 1)
const at = (monday: Date, day: number, hour = 18) => {
  const date = addDays(monday, day)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

function squat(id: string, userId: string, startedAt: string, weightKg: number) {
  return {
    id,
    user_id: userId,
    title: 'Séance E2E',
    started_at: startedAt,
    ended_at: null,
    program_session_id: null,
    coach_prescription_id: null,
    coach_prescription: null,
    heart_rate: null,
    workout_exercises: [
      {
        exercise: { name: 'Squat', muscle_group: 'quadriceps', secondary_muscle_groups: [] },
        sets: [{ weight_kg: weightKg, reps: 5, set_type: 'normal', rpe: 8 }],
      },
    ],
  }
}

type Scenario = 'reviews' | 'no-clients' | 'reviews-error' | 'real-reviews-query'

type Captured = { reviewsVariables: Array<Record<string, unknown>>; mutations: number }

async function mockCoach(page: Page, scenario: Scenario): Promise<Captured> {
  const captured: Captured = { reviewsVariables: [], mutations: 0 }
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const raw = route.request().postData() ?? ''
    let payload: { query?: string; variables?: Record<string, unknown> } = {}
    try {
      payload = JSON.parse(raw)
    } catch {
      // corps non JSON : laissé passer
    }
    if (/^\s*mutation\b/.test(payload.query ?? '')) {
      // Compteur « Cours » du menu : une lecture, exposée comme mutation car la fonction SQL est VOLATILE.
      if (!/mutation get_my_group_classes\b/.test(payload.query ?? '')) captured.mutations += 1
      await route.fulfill({ json: { data: {} } })
      return
    }
    const coachId = userIdFromAuthorization(await route.request().headerValue('authorization')) ?? 'coach'
    const relation = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
      id: `rel-${id}`,
      coach_id: coachId,
      athlete_id: id,
      invited_email: `${name.split(' ')[0].toLowerCase()}.bilans@example.com`,
      contact_email: null,
      status: 'active',
      created_at: daysAgo(90),
      share_body_metrics: false,
      share_nutrition: false,
      sharing_requested_at: null,
      athlete: { id, display_name: name },
      ...extra,
    })
    if (raw.includes('ListMyCoachClients')) {
      const relations =
        scenario === 'no-clients'
          ? []
          : [
              relation(LEA, 'Léa Priorité'),
              relation(BRUNO, 'Bruno Régulier', {
                share_body_metrics: true,
                share_nutrition: true,
                contact_email: 'bruno.bilans@example.com',
              }),
              relation(CHLOE, 'Chloé Tranquille'),
            ]
      await route.fulfill({ json: { data: { coach_clients: relations } } })
      return
    }
    if (raw.includes('GetCoachPortfolio')) {
      await route.fulfill({
        json: {
          data: {
            workouts:
              scenario === 'no-clients'
                ? []
                : [
                    squat('p-lea', LEA, daysAgo(20), 80),
                    squat('p-bruno', BRUNO, daysAgo(1), 110),
                    squat('p-chloe', CHLOE, daysAgo(2), 60),
                  ],
            meal_log_entries: [],
            programs: [],
          },
        },
      })
      return
    }
    if (raw.includes('GetCoachWeeklyReviews') && scenario !== 'real-reviews-query') {
      captured.reviewsVariables.push(payload.variables ?? {})
      if (scenario === 'reviews-error') {
        await route.fulfill({ status: 500, json: { errors: [{ message: 'panne simulée' }] } })
        return
      }
      const showsLastWeek = payload.variables?.weekStart === LAST_MONDAY.toISOString()
      await route.fulfill({
        json: {
          data: {
            workouts: showsLastWeek
              ? [squat('w-bruno', BRUNO, at(LAST_MONDAY, 1), 110), squat('w-bruno-prev', BRUNO, at(LAST_MONDAY, -6), 100)]
              : [],
            history: showsLastWeek
              ? [
                  {
                    id: 'h-bruno',
                    user_id: BRUNO,
                    started_at: at(LAST_MONDAY, -30),
                    program_session_id: null,
                    workout_exercises: [
                      { exercise: { name: 'Squat' }, sets: [{ weight_kg: 105, reps: 5, set_type: 'normal' }] },
                    ],
                  },
                ]
              : [],
            meal_log_entries: showsLastWeek
              ? [
                  { user_id: BRUNO, logged_date: at(LAST_MONDAY, 1).slice(0, 10), calories: 2300, protein_g: 150 },
                  // Renvoyé à tort pour un client sans opt-in : ne doit jamais s'afficher.
                  { user_id: LEA, logged_date: at(LAST_MONDAY, 1).slice(0, 10), calories: 4321, protein_g: 10 },
                ]
              : [],
            nutrition_settings: [{ user_id: BRUNO, daily_calorie_target: 2000, protein_pct: 30 }],
            weight_entries: showsLastWeek ? [{ user_id: BRUNO, weight_kg: 79.4, logged_at: at(LAST_MONDAY, 2, 8) }] : [],
            weight_before: showsLastWeek ? [{ user_id: BRUNO, weight_kg: 80, logged_at: at(LAST_MONDAY, -3, 8) }] : [],
          },
        },
      })
      return
    }
    await route.fallback()
  })
  return captured
}

async function openReviews(page: Page) {
  await loginWithLocalCoachAccount(page, coachAccount!)
  await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
  await page.goto('/coach/reviews')
  await expect(page.getByRole('heading', { level: 1, name: 'Bilans de la semaine' })).toBeVisible({ timeout: 30_000 })
}

test.describe('coach : bilans de la semaine', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('liste les clients par priorité avec leur bilan, recherche, filtre, copie et navigation', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const captured = await mockCoach(page, 'reviews')
    await openReviews(page)

    await expect(page.getByTestId('weekly-reviews-range')).toContainText('Semaine dernière')
    const rows = page.getByTestId('weekly-reviews-row')
    await expect(rows).toHaveCount(3)
    // Priorité : le client signalé par « Qui a besoin de vous » d'abord, puis par nom.
    await expect(rows.nth(0)).toContainText('Léa Priorité')
    await expect(rows.nth(0).getByTestId('weekly-reviews-priority')).toHaveText('Prioritaire')
    await expect(rows.nth(0)).toContainText(/Aucune séance depuis (19|20|21) jours/)
    await expect(rows.nth(0).getByTestId('weekly-reviews-row-empty')).toBeVisible()
    await expect(rows.nth(0)).not.toContainText('4321')
    await expect(rows.nth(1)).toContainText('Bruno Régulier')
    await expect(rows.nth(1)).toContainText('Sur les rails')
    await expect(rows.nth(2)).toContainText('Chloé Tranquille')

    // Une seule requête agrégée pour le lot ; nutrition et poids seulement pour l'opt-in.
    expect(captured.reviewsVariables).toHaveLength(1)
    expect(captured.reviewsVariables[0].athleteIds).toEqual([LEA, BRUNO, CHLOE])
    expect(captured.reviewsVariables[0].nutritionIds).toEqual([BRUNO])
    expect(captured.reviewsVariables[0].weightIds).toEqual([BRUNO])

    const bruno = rows.nth(1)
    const stats = bruno.getByTestId('weekly-reviews-stats')
    await expect(stats).toContainText('1 séance')
    await expect(stats).toContainText('550 kg')
    await expect(stats).toContainText('+10 % vs semaine précédente')
    await expect(bruno.getByTestId('weekly-reviews-nutrition')).toHaveText(/^2\s300 kcal\/j$/)
    await expect(stats).toContainText('+15 % vs objectif')
    await expect(bruno.getByTestId('weekly-reviews-weight')).toHaveText('79,4 kg')
    await expect(stats).toContainText('−0,6 kg')
    await expect(stats).toContainText('1 record')
    await expect(bruno.getByRole('link', { name: 'Envoyer par email le bilan à Bruno Régulier' })).toHaveAttribute(
      'href',
      /^mailto:bruno\.bilans@example\.com\?subject=/,
    )
    await expect(page.getByTestId('coach-help-link').first()).toHaveAttribute('href', /\/help\/coach\/bilans-semaine$/)

    await bruno.getByRole('button', { name: 'Copier le bilan de Bruno Régulier' }).click()
    await expect(page.getByText('Bilan copié : collez-le dans un message ou un email.')).toBeVisible()
    const clipboard = await page.evaluate(() => navigator.clipboard.readText())
    expect(clipboard).toMatch(/^Bilan de la semaine du .+ — Bruno Régulier/)
    expect(clipboard).toContain('• Records : 1')

    // Recherche sans accents, puis filtre « À voir en priorité ».
    await page.getByRole('searchbox', { name: 'Rechercher un client' }).fill('chloe')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Chloé Tranquille')
    await page.getByRole('searchbox', { name: 'Rechercher un client' }).fill('')
    await page.getByRole('radio', { name: /À voir en priorité \(1\)/ }).click()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Léa Priorité')
    await page.getByRole('radio', { name: /Tous \(3\)/ }).click()
    await expect(rows).toHaveCount(3)

    // Semaine précédente : nouvelle requête, bilan vide ; retour à la semaine écoulée.
    await page.getByRole('button', { name: 'Semaine précédente' }).click()
    await expect(page.getByTestId('weekly-reviews-range')).toContainText('Il y a 2 semaines')
    await expect(bruno.getByTestId('weekly-reviews-row-empty')).toBeVisible()
    await page.getByRole('button', { name: 'Semaine dernière' }).click()
    await expect(bruno.getByTestId('weekly-reviews-stats')).toContainText('550 kg')
    await page.getByRole('button', { name: 'Semaine suivante' }).click()
    await expect(page.getByTestId('weekly-reviews-range')).toContainText('Cette semaine')
    await expect(page.getByRole('button', { name: 'Semaine suivante' })).toBeDisabled()

    await rows.nth(1).getByRole('link', { name: 'Ouvrir la fiche de Bruno Régulier' }).click()
    await expect(page).toHaveURL(new RegExp(`/coach/clients/${BRUNO}$`))
    expect(captured.mutations).toBe(0)
  })

  test('affiche une erreur réessayable si les bilans ne se chargent pas', async ({ page }) => {
    await mockCoach(page, 'reviews-error')
    await openReviews(page)
    const error = page.getByTestId('query-error-state')
    await expect(error).toBeVisible({ timeout: 30_000 })
    await expect(error.getByRole('button', { name: 'Réessayer' })).toBeVisible()
  })

  test('invite à ajouter un client quand aucun n’est actif', async ({ page }) => {
    await mockCoach(page, 'no-clients')
    await openReviews(page)
    const empty = page.getByTestId('weekly-reviews-empty')
    await expect(empty).toContainText('Aucun client actif pour le moment')
    await expect(empty.getByRole('link', { name: 'Inviter un client' })).toHaveAttribute('href', '/coach/clients')
  })

  test('la requête agrégée est acceptée par Hasura (lecture seule, identifiants fictifs)', async ({ page }) => {
    const responses: number[] = []
    page.on('response', async (response) => {
      if (!NHOST_GRAPHQL_URL.test(response.url())) return
      if (!(response.request().postData() ?? '').includes('GetCoachWeeklyReviews')) return
      const body = await response.json().catch(() => null)
      responses.push(body && !body.errors ? 200 : 500)
    })
    await mockCoach(page, 'real-reviews-query')
    await openReviews(page)
    // Clients fictifs : Hasura ne renvoie rien (permissions), chaque ligne est vide.
    await expect(page.getByTestId('weekly-reviews-row-empty')).toHaveCount(3, { timeout: 30_000 })
    await expect(page.getByTestId('query-error-state')).toHaveCount(0)
    expect(responses).toEqual([200])
  })

  test('reste utilisable sur mobile (375 px) et passe par l’onglet Clients', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await mockCoach(page, 'reviews')
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')
    await page.getByTestId('coach-clients-weekly-reviews-link').click()
    await expect(page).toHaveURL(/\/coach\/reviews$/)

    const rows = page.getByTestId('weekly-reviews-row')
    await expect(rows.nth(1).getByTestId('weekly-reviews-stats')).toBeVisible({ timeout: 30_000 })
    const bottomNav = page.getByRole('navigation', { name: 'Navigation coach' }).last()
    await expect(bottomNav.getByRole('link', { name: 'Clients' })).toHaveAttribute('aria-current', 'page')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(1)
    for (const testId of ['weekly-reviews-toolbar', 'weekly-reviews-list']) {
      const inner = await page.getByTestId(testId).evaluate((element) => element.scrollWidth - element.clientWidth)
      expect(inner).toBeLessThanOrEqual(1)
    }
    await expect(rows.nth(1).getByRole('button', { name: 'Copier le bilan de Bruno Régulier' })).toBeVisible()
  })
})
