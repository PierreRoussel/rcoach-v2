import { expect, test, type Page } from '@playwright/test'

import {
  enableTips,
  loginWithCachedSession,
  readLocalCoachTestAccount,
  readLocalTestAccount,
  type LocalTestAccount,
} from '../helpers/auth'
import { expectNoAxeViolations, type AxeExclusion } from '../helpers/axe'
import { mockFreshAthlete } from '../helpers/athlete-empty'
import { mockEmptyCoachPortfolio } from '../helpers/coach-empty'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/**
 * SPEC-A11Y-001 — audit axe-core (WCAG 2.1 A/AA) des pages clés, en Crème (clair)
 * et en Obsidienne (sombre). Les mutations GraphQL sont interceptées : aucune
 * écriture sur l'instance réelle pendant l'audit.
 */
const account = readLocalTestAccount()
const coachAccount = readLocalCoachTestAccount()

const COLOR_MODES = ['light', 'dark'] as const
type ColorMode = (typeof COLOR_MODES)[number]

type AuditedPage = { name: string; path: string; exclusions?: AxeExclusion[] }

const PUBLIC_PAGES: AuditedPage[] = [
  { name: 'accueil', path: '/' },
  { name: 'tarifs', path: '/tarifs' },
  { name: 'pour les coachs', path: '/pour-les-coachs' },
  { name: 'centre d’aide', path: '/help' },
  { name: 'guide d’aide', path: '/help/athlete/journal-alimentaire' },
  { name: 'fiche exercice', path: '/exercices/pectoraux/developpe-couche' },
  { name: 'calculateur', path: '/outils/bmr' },
  { name: 'confidentialité', path: '/legal/privacy' },
  { name: 'suppression de compte', path: '/legal/suppression-compte' },
  { name: 'données Health Connect', path: '/legal/health-connect' },
  { name: 'connexion', path: '/auth/login' },
  { name: 'inscription', path: '/auth/register' },
]

const ATHLETE_PAGES: AuditedPage[] = [
  { name: 'accueil', path: '/app' },
  { name: 'diète', path: '/app/diet' },
  { name: 'objectif poids', path: '/app/goals' },
  { name: 'historique', path: '/app/workouts' },
  { name: 'profil', path: '/app/profile' },
  { name: 'ajout d’aliment', path: '/app/diet/add?mealType=lunch' },
  { name: 'offres premium', path: '/app/premium' },
]

const COACH_PAGES: AuditedPage[] = [
  { name: 'tableau de bord', path: '/coach' },
  { name: 'liste clients', path: '/coach/clients' },
  { name: 'statistiques', path: '/coach/analytics' },
]

/** Athlète au premier lancement (compte neuf simulé) : états vides guidés. */
const ATHLETE_FIRST_RUN_PAGES: AuditedPage[] = [
  { name: 'séances vides', path: '/app/sessions' },
  { name: 'historique vide', path: '/app/sessions?tab=history' },
  { name: 'statistiques vides', path: '/app/sessions?tab=stats' },
  { name: 'objectif poids vide', path: '/app/goals' },
  { name: 'fil vide', path: '/app/friends' },
  { name: 'calendrier vide', path: '/app/planning' },
]

/** Coach au premier lancement (portefeuille vide simulé) : états vides guidés. */
const COACH_FIRST_RUN_PAGES: AuditedPage[] = [
  { name: 'tableau de bord vide', path: '/coach' },
  { name: 'programmes vides', path: '/coach/programs' },
  { name: 'statistiques vides', path: '/coach/analytics' },
]

async function useColorMode(page: Page, colorMode: ColorMode) {
  await page.addInitScript((mode) => {
    localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: mode }))
  }, colorMode)
}

/** Lecture seule : toute mutation GraphQL reçoit une réponse vide sans atteindre Hasura. */
async function blockGraphqlMutations(page: Page) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    if (/^\s*(#[^\n]*\n\s*)*mutation\b/.test(query)) {
      await route.fulfill({ json: { data: {} } })
      return
    }
    await route.fallback()
  })
}

/** Page chargée : titre principal affiché, réseau au repos, squelettes retirés. */
async function waitForContent(page: Page) {
  await expect(page.locator('h1').first()).toBeVisible({ timeout: 30_000 })
  await prepareStablePage(page)
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined)
}

async function audit(page: Page, target: AuditedPage) {
  await page.goto(target.path)
  await waitForContent(page)
  await expectNoAxeViolations(page, target.exclusions)
}

for (const colorMode of COLOR_MODES) {
  test.describe(`audit axe — pages publiques (${colorMode})`, () => {
    for (const target of PUBLIC_PAGES) {
      test(`${target.name} (${target.path})`, async ({ page }) => {
        await useColorMode(page, colorMode)
        await blockGraphqlMutations(page)
        await audit(page, target)
      })
    }
  })

  test.describe(`audit axe — espace athlète (${colorMode})`, () => {
    test.skip(!account, 'Pas de compte de test dans .local/test-account.md')

    for (const target of ATHLETE_PAGES) {
      test(`${target.name} (${target.path})`, async ({ page }) => {
        await useColorMode(page, colorMode)
        await blockGraphqlMutations(page)
        await signIn(page, account!)
        await page.goto(target.path)
        await dismissAccountDialogs(page)
        await waitForContent(page)
        await expectNoAxeViolations(page, target.exclusions)
      })
    }
  })

  test.describe(`audit axe — espace coach (${colorMode})`, () => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    for (const target of COACH_PAGES) {
      test(`${target.name} (${target.path})`, async ({ page }) => {
        await useColorMode(page, colorMode)
        await blockGraphqlMutations(page)
        await signIn(page, coachAccount!)
        await page.goto(target.path)
        await dismissAccountDialogs(page)
        await waitForContent(page)
        await expectNoAxeViolations(page, target.exclusions)
      })
    }
  })
}

for (const colorMode of COLOR_MODES) {
  test.describe(`audit axe — coach au premier lancement (${colorMode})`, () => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    for (const target of COACH_FIRST_RUN_PAGES) {
      test(`${target.name} (${target.path})`, async ({ page }) => {
        await useColorMode(page, colorMode)
        // Mutations interceptées et lectures vidées : aucune écriture, aucun compte créé.
        await enableTips(page)
        await mockEmptyCoachPortfolio(page)
        await signIn(page, coachAccount!)
        await page.goto(target.path)
        await dismissAccountDialogs(page)
        await waitForContent(page)
        await expectNoAxeViolations(page, target.exclusions)
      })
    }
  })
}

for (const colorMode of COLOR_MODES) {
  test.describe(`audit axe — athlète au premier lancement (${colorMode})`, () => {
    test.skip(!account, 'Pas de compte de test dans .local/test-account.md')

    for (const target of ATHLETE_FIRST_RUN_PAGES) {
      test(`${target.name} (${target.path})`, async ({ page }) => {
        await useColorMode(page, colorMode)
        // Mutations interceptées et lectures vidées : aucune écriture, aucun compte créé.
        await enableTips(page)
        await mockFreshAthlete(page)
        await signIn(page, account!)
        await page.goto(target.path)
        await dismissAccountDialogs(page)
        await waitForContent(page)
        await expectNoAxeViolations(page, target.exclusions)
      })
    }
  })
}

/** Séance libre locale (brouillon IndexedDB) : rien n'est enregistré côté serveur. */
const AUDIT_DRAFT = {
  id: 'current',
  title: 'Audit axe',
  startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  sessionMode: 'circuit',
  defaultRestSeconds: 90,
  activeStepIndex: 0,
  lastCompletedStep: null,
  sourceTemplateId: null,
  exercises: [
    {
      lineKey: 'axe-line',
      exerciseId: '00000000-0000-4000-8000-0000000a11e1',
      exerciseName: 'Développé couché',
      exerciseNameFr: 'Développé couché',
      muscleGroup: 'chest',
      equipment: 'barbell',
      trackingMode: 'auto',
      defaultRestSeconds: 90,
      sets: [0, 1].map((setIndex) => ({
        setIndex,
        setType: 'normal',
        weightKg: 20,
        reps: 10,
        restSeconds: 90,
        completedAt: null,
      })),
    },
  ],
}

/** Pas d'appel Open Food Facts réel pendant l'audit de l'ajout d'aliment. */
async function mockOffLive(page: Page) {
  await page.route(/openfoodfacts\.org|\/api\/off/, (route) => route.fulfill({ json: { products: [], hits: [] } }))
}

/** Parcours qui demandent une interaction ou un état local (SPEC-A11Y-001). */
for (const colorMode of COLOR_MODES) {
  test.describe(`audit axe — parcours athlète (${colorMode})`, () => {
    test.skip(!account, 'Pas de compte de test dans .local/test-account.md')
    // Connexion + recherche catalogue réelle : plus long qu'un simple chargement de page.
    test.slow()

    test.beforeEach(async ({ page }) => {
      await useColorMode(page, colorMode)
      await blockGraphqlMutations(page)
      await signIn(page, account!)
    })

    test('séance active (brouillon local)', async ({ page }) => {
      await dismissAccountDialogs(page)
      await writeActiveDraft(page, AUDIT_DRAFT)
      try {
        await page.goto('/app/workout/active')
        await dismissAccountDialogs(page)
        await expect(page.getByRole('button', { name: 'Terminer la séance' }).first()).toBeVisible({ timeout: 30_000 })
        await prepareStablePage(page)
        await expectNoAxeViolations(page)
      } finally {
        await writeActiveDraft(page, null)
      }
    })

    test('ajout d’aliment : feuille de portion ouverte', async ({ page }) => {
      await mockOffLive(page)
      await page.goto('/app/diet/add?mealType=lunch')
      await dismissAccountDialogs(page)
      await page.locator('#food-search').fill('riz cuit')
      const result = page.locator('button[title]').filter({ hasText: /riz/i }).first()
      await expect(result).toBeVisible({ timeout: 20_000 })
      await result.click()
      await expect(page.getByRole('dialog').locator('label[for="portion-quantity"]')).toBeVisible()
      await prepareStablePage(page)
      await expectNoAxeViolations(page)
    })
  })

  test.describe(`audit axe — fiche client coach (${colorMode})`, () => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    test('fiche client (/coach/clients/:id)', async ({ page }) => {
      await useColorMode(page, colorMode)
      await blockGraphqlMutations(page)
      await signIn(page, coachAccount!)
      await page.goto('/coach')
      await dismissAccountDialogs(page)
      // La ligne « Moi-même » (profil sportif du coach) n'est pas une fiche client.
      const row = page.getByTestId('coach-portfolio-row').filter({ hasNotText: 'Moi-même' }).first()
      await expect(page.getByTestId('coach-portfolio-row').first()).toBeVisible({ timeout: 30_000 })
      test.skip((await row.count()) === 0, 'Aucun client actif sur le compte coach')
      await row.click()
      await expect(page).toHaveURL(/\/coach\/clients\/[^/]+$/)
      await expect(page.getByTestId('client-tile-risk')).toBeVisible({ timeout: 30_000 })
      await waitForContent(page)
      await expectNoAxeViolations(page)
    })
  })
}

async function signIn(page: Page, user: LocalTestAccount) {
  await loginWithCachedSession(page, user)
  await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
}
