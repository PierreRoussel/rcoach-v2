import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, waitForNetworkQuiet } from '../helpers/stable'

/**
 * Requêtes GraphQL au chargement des écrans athlète les plus utilisés (budget réseau mobile) :
 * pas de profil lu deux fois au démarrage, pas de catalogue d'exercices complet sur l'accueil,
 * pas de pagination de tout l'historique ni des stats sur l'onglet Historique.
 */
const account = readLocalTestAccount()

function operationName(postData: string | null): string | null {
  if (!postData) return null
  try {
    const body = JSON.parse(postData) as { operationName?: string; query?: string }
    return body.operationName ?? /(?:query|mutation)\s+(\w+)/.exec(body.query ?? '')?.[1] ?? null
  } catch {
    return null
  }
}

/** Opérations GraphQL envoyées par la page à partir de maintenant. */
function recordOperations(page: Page): string[] {
  const operations: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !NHOST_GRAPHQL_URL.test(request.url())) return
    const name = operationName(request.postData())
    if (name) operations.push(name)
  })
  return operations
}

const count = (operations: string[], name: string) => operations.filter((op) => op === name).length

test.describe('requêtes au démarrage des écrans athlète', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip requêtes au démarrage')
  test.use({ viewport: { width: 390, height: 844 } })

  test('accueil : profil lu une fois, catalogue d’exercices non chargé', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)

    // Rechargement à froid de l'accueil (cache React Query vide, aucun brouillon de séance).
    const operations = recordOperations(page)
    await page.goto('/app')
    // Opération attendue d'abord, puis réseau au repos (borné) : une lecture en trop
    // arrive dans la même rafale de démarrage.
    await expect.poll(() => operations).toContain('ListExerciseMergeMap')
    await waitForNetworkQuiet(page)
    await expect(page.getByRole('main')).toBeVisible()

    expect(count(operations, 'GetMyProfile')).toBe(1)
    expect(operations).toContain('ListExerciseMergeMap')
    expect(operations).not.toContain('ListAllExercises')
  })

  test('historique : ni stats ni historique complet avant d’ouvrir l’onglet Stats', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)

    const operations = recordOperations(page)
    await page.goto('/app/sessions?tab=history')
    await expect.poll(() => operations).toContain('ListMyWorkoutsPage')
    await waitForNetworkQuiet(page)
    await expect(page.getByRole('heading', { name: 'Historique' })).toBeVisible()

    expect(operations).toContain('ListMyWorkoutsPage')
    expect(operations).not.toContain('ListMyWorkoutsStatsAllPage')
    expect(operations).not.toContain('ListMyWorkoutsStatsPage')

    // L'onglet Stats se monte à la demande et charge ses séances.
    const statsRequest = page.waitForRequest(
      (request) =>
        NHOST_GRAPHQL_URL.test(request.url()) &&
        /^ListMyWorkoutsStats(All)?Page$/.test(operationName(request.postData()) ?? ''),
      { timeout: 20_000 },
    )
    await page.getByRole('tab', { name: 'Stats' }).click()
    await statsRequest
    await expect(page).toHaveURL(/tab=stats/)
  })
})
