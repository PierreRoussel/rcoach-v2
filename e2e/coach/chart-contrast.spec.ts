import { expect, test, type Page } from '@playwright/test'

import { graphicContrastRatio, textContrastRatio } from '../helpers/a11y'
import {
  loginWithLocalAccount,
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
  readLocalTestAccount,
  userIdFromAuthorization,
} from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

// WCAG 1.4.11 : barres, lignes et secteurs des graphiques coach / admin ≥ 3:1 sur la carte,
// en Crème (clair) comme en Obsidienne (sombre) ; texte de légende et d'infobulle ≥ 4,5:1.
const coachAccount = readLocalCoachTestAccount()
const account = readLocalTestAccount()

const COLOR_MODES = ['light', 'dark'] as const
const DAY_MS = 86_400_000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString()
const dateKey = (days: number) => daysAgo(days).slice(0, 10)

async function useColorMode(page: Page, colorMode: (typeof COLOR_MODES)[number]) {
  await page.addInitScript((mode) => {
    localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: mode }))
  }, colorMode)
}

const ATHLETES = [
  { id: '00000000-0000-4000-8000-0000000000e1', name: 'Alice Graphique', reps: 10 },
  { id: '00000000-0000-4000-8000-0000000000e2', name: 'Bruno Graphique', reps: 6 },
]

/** Clients et séances simulés : volume par client + graphiques de rétention. */
async function mockCoachAnalytics(page: Page) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    const coachId = userIdFromAuthorization(await route.request().headerValue('authorization')) ?? 'coach'
    if (body.includes('ListMyCoachClients')) {
      await route.fulfill({
        json: {
          data: {
            coach_clients: ATHLETES.map((athlete, index) => ({
              id: `rel-chart-${index}`,
              coach_id: coachId,
              athlete_id: athlete.id,
              invited_email: `graphique${index}@example.com`,
              status: 'active',
              created_at: daysAgo(120),
              share_body_metrics: false,
              share_nutrition: false,
              athlete: { id: athlete.id, display_name: athlete.name },
            })),
          },
        },
      })
      return
    }
    if (body.includes('ListClientWorkouts')) {
      await route.fulfill({
        json: {
          data: {
            workouts: ATHLETES.map((athlete, index) => ({
              id: `workout-chart-${index}`,
              title: 'Séance',
              started_at: daysAgo(index + 1),
              ended_at: daysAgo(index + 1),
              user: { id: athlete.id, display_name: athlete.name },
              workout_exercises: [
                {
                  equipment: null,
                  exercise: { name: 'Squat', muscle_group: 'legs', secondary_muscle_groups: [], equipment: null },
                  sets: [{ weight_kg: 80, reps: athlete.reps, set_type: 'normal' }],
                },
              ],
            })),
          },
        },
      })
      return
    }
    if (body.includes('GetCoachRetention')) {
      await route.fulfill({
        json: {
          data: {
            workouts: ATHLETES.flatMap((athlete) => [
              { user_id: athlete.id, started_at: daysAgo(3), program_session_id: null },
              { user_id: athlete.id, started_at: daysAgo(45), program_session_id: null },
            ]),
            programs: [],
          },
        },
      })
      return
    }
    await route.fallback()
  })
}

const ADMIN_METRICS = {
  summary: { totalUsers: 120, newUsersInRange: 12 },
  signupsDaily: [5, 4, 3].map((count, index) => ({ date: dateKey(3 - index), count, cumulative: 100 + count })),
  activeUsersDaily: [8, 9, 7].map((dau, index) => ({ date: dateKey(3 - index), dau })),
  subscriptionsBreakdown: [
    { tier: 'premium', status: 'active', billingPeriod: 'monthly', count: 6 },
    { tier: 'premium', status: 'active', billingPeriod: 'annual', count: 3 },
  ],
  featureUsageDaily: {
    workoutsDaily: [4, 6].map((count, index) => ({ date: dateKey(2 - index), count })),
    mealsDaily: [7, 5].map((count, index) => ({ date: dateKey(2 - index), count })),
    weightGoalsDaily: [],
    friendshipsDaily: [],
    coachClientsDaily: [],
    activeCoaches: 2,
  },
  funnel: { registered: 120, onboardingCompleted: 90, firstWorkout: 60, firstMeal: 50, trialStarted: 20 },
  retentionCohorts: [],
  revenue: { monthlySubscribers: 6, annualSubscribers: 3, mrrCents: 6000, arrCents: 72000, isEstimate: true },
  churnReasons: [{ reason: 'prix', count: 2 }],
  ops: {},
}

/** Profil promu admin + KPI simulés (fonction `admin-kpi`). */
async function mockAdminAnalytics(page: Page) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('GetMyProfile')) {
      const response = await route.fetch()
      const json = await response.json()
      const profile = json?.data?.profiles?.[0]
      if (profile) profile.role = 'admin'
      await route.fulfill({ json })
      return
    }
    await route.fallback()
  })
  await page.route(/\/admin-kpi$/, async (route) => {
    const action = (route.request().postDataJSON() as { action?: string } | null)?.action
    await route.fulfill({ json: { value: action === 'metrics' ? ADMIN_METRICS : {} } })
  })
}

test.describe('graphiques coach : contraste des séries', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  for (const colorMode of COLOR_MODES) {
    test(`statistiques coach lisibles en thème ${colorMode === 'light' ? 'Crème' : 'Obsidienne'}`, async ({ page }) => {
      await useColorMode(page, colorMode)
      await mockCoachAnalytics(page)
      await loginWithLocalCoachAccount(page, coachAccount!)
      await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
      await page.goto('/coach/analytics')
      await prepareStablePage(page)

      const volumeChart = page.locator('figure', { hasText: 'Volume par client' })
      const volumeBar = volumeChart.locator('.recharts-bar-rectangle path').first()
      await expect(volumeBar).toBeVisible({ timeout: 30_000 })
      expect(await graphicContrastRatio(volumeBar)).toBeGreaterThanOrEqual(3)

      const retention = page.getByTestId('coach-retention')
      const adherenceBar = retention.locator('.recharts-bar-rectangle path').last()
      await expect(adherenceBar).toBeVisible()
      expect(await graphicContrastRatio(adherenceBar)).toBeGreaterThanOrEqual(3)

      const legend = retention.locator('.recharts-legend-item-text').first()
      expect(await textContrastRatio(legend)).toBeGreaterThanOrEqual(4.5)
    })
  }
})

test.describe('graphiques admin : contraste et séries distinctes', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  for (const colorMode of COLOR_MODES) {
    test(`analytics admin lisibles en thème ${colorMode === 'light' ? 'Crème' : 'Obsidienne'}`, async ({ page }) => {
      await useColorMode(page, colorMode)
      await mockAdminAnalytics(page)
      await loginWithLocalAccount(page, account!)
      await page.goto('/coach/admin?tab=analytics')
      await dismissAccountDialogs(page)
      await prepareStablePage(page)

      const lines = page.locator('.recharts-line-curve')
      await expect(lines).toHaveCount(5, { timeout: 30_000 })
      for (const line of await lines.all()) {
        expect(await graphicContrastRatio(line, 'stroke')).toBeGreaterThanOrEqual(3)
      }
      const bars = page.locator('.recharts-bar-rectangle path')
      await expect(bars.first()).toBeVisible()
      for (const bar of await bars.all()) {
        expect(await graphicContrastRatio(bar)).toBeGreaterThanOrEqual(3)
      }

      // Séries d'un même graphique : couleurs distinctes (cumul ≠ inscriptions, DAU ≠ WAU ≠ MAU…).
      const strokesByChart = await page.locator('.recharts-line').evaluateAll((elements) =>
        elements.map((element) => ({
          chart: [...document.querySelectorAll('.recharts-wrapper')].indexOf(element.closest('.recharts-wrapper')!),
          stroke: getComputedStyle(element.querySelector('.recharts-line-curve')!).stroke,
        })),
      )
      for (const chart of new Set(strokesByChart.map((entry) => entry.chart))) {
        const strokes = strokesByChart.filter((entry) => entry.chart === chart).map((entry) => entry.stroke)
        expect(new Set(strokes).size).toBe(strokes.length)
      }

      const legend = page.locator('.recharts-legend-item-text').first()
      expect(await textContrastRatio(legend)).toBeGreaterThanOrEqual(4.5)
    })
  }
})
