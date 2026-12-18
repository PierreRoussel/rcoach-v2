import { expect, test, type BrowserContext, type Page } from '@playwright/test'

import { findAllowedDomain, isAllowedDataHost } from '../../src/lib/privacy/allowed-domains'
import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { blockGraphqlMutations } from '../helpers/graphql-guard'
import { dismissAccountDialogs, waitForNetworkQuiet } from '../helpers/stable'

/**
 * SPEC-RGPD-007 — aucune requête réseau vers un domaine hors liste blanche
 * (`src/lib/privacy/allowed-domains.ts`, usage `data`) sur les pages publiques clés
 * et un parcours athlète en lecture seule (mutations GraphQL bloquées).
 */
const account = readLocalTestAccount()

/** Requêtes vers un autre hôte que l'application, pour tout le contexte (pages et workers). */
function recordThirdPartyRequests(context: BrowserContext, appOrigin: string): string[] {
  const appHost = new URL(appOrigin).host
  const offenders: string[] = []
  context.on('request', (request) => {
    const url = new URL(request.url())
    if (!/^(https?|wss?):$/.test(url.protocol) || url.host === appHost) return
    if (!isAllowedDataHost(url.hostname)) {
      const usage = findAllowedDomain(url.hostname)?.usage ?? 'inconnu'
      offenders.push(`${url.hostname} (${usage}) ← ${request.resourceType()} ${url.origin}${url.pathname}`)
    }
  })
  return offenders
}

async function visit(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 15_000 })
  await waitForNetworkQuiet(page)
}

test.describe('domaines tiers — pages publiques', () => {
  test('accueil, tarifs, blog, exercices, outils, connexion et pages légales', async ({ page, baseURL }) => {
    const offenders = recordThirdPartyRequests(page.context(), baseURL!)
    for (const path of [
      '/',
      '/tarifs',
      '/blog',
      '/exercices',
      '/outils',
      '/login',
      '/legal/privacy',
      '/legal/health-connect',
    ]) {
      await visit(page, path)
    }
    expect(offenders).toEqual([])
  })
})

test.describe('domaines tiers — parcours athlète en lecture', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip e2e auth')

  test('accueil, diète, recherche d’aliment et profil', async ({ page, baseURL }) => {
    const offenders = recordThirdPartyRequests(page.context(), baseURL!)
    await blockGraphqlMutations(page)

    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    await waitForNetworkQuiet(page)

    await visit(page, '/app/diet')
    await visit(page, '/app/diet/add?mealType=breakfast')
    await page.locator('#food-search').fill('yaourt')
    await expect(page.locator('button[title]').first()).toBeVisible({ timeout: 20_000 })
    await waitForNetworkQuiet(page)

    await visit(page, '/app/profile')

    expect(offenders).toEqual([])
  })
})
