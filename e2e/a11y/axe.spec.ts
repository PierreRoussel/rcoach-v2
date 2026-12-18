import { expect, test, type Page } from '@playwright/test'

import {
  loginWithCachedSession,
  readLocalCoachTestAccount,
  readLocalTestAccount,
  type LocalTestAccount,
} from '../helpers/auth'
import { expectNoAxeViolations, type AxeExclusion } from '../helpers/axe'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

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
  { name: 'connexion', path: '/auth/login' },
]

const ATHLETE_PAGES: AuditedPage[] = [
  { name: 'accueil', path: '/app' },
  { name: 'diète', path: '/app/diet' },
  { name: 'objectif poids', path: '/app/goals' },
  { name: 'historique', path: '/app/workouts' },
  { name: 'profil', path: '/app/profile' },
]

const COACH_PAGES: AuditedPage[] = [
  { name: 'tableau de bord', path: '/coach' },
  { name: 'liste clients', path: '/coach/clients' },
  { name: 'statistiques', path: '/coach/analytics' },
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

async function signIn(page: Page, user: LocalTestAccount) {
  await loginWithCachedSession(page, user)
  await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
}
