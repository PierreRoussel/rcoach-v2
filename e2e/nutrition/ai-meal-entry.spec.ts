import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

function food(id: string, name: string, calories: number) {
  return {
    id,
    user_id: null,
    barcode: null,
    name,
    brand: null,
    calories,
    carbs_g: 20,
    protein_g: 10,
    fat_g: 2,
    salt_g: null,
    sugar_g: null,
    saturated_fat_g: null,
    serving_size_g: 100,
    serving_label: '100 g',
    source: 'ciqual',
    off_product_id: null,
    ciqual_code: id,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  }
}

const RICE = food('00000000-0000-4000-8000-0000000a1001', 'Riz e2eia blanc, cuit', 130)
const RICE_RAW = food('00000000-0000-4000-8000-0000000a1002', 'Riz e2eia blanc, cru', 350)
const CHICKEN = food('00000000-0000-4000-8000-0000000a1003', 'Poulet e2eia, blanc, cuit', 160)

/** Sortie bouchonnée de la fonction analyze-meal-text (aucun appel LLM en e2e). */
const ANALYSIS = {
  remaining: 2,
  items: [
    { label: 'riz', quantity: 150, unit: 'g', gramsEstimate: 150, searchQuery: 'riz e2eia blanc cuit', confidence: 0.95, estimatedKcal: 190 },
    { label: 'un blanc de poulet', quantity: 1, unit: 'unite', gramsEstimate: 120, searchQuery: 'poulet e2eia blanc', confidence: 0.6, estimatedKcal: 190 },
    { label: 'plat mystère', quantity: 1, unit: 'portion', gramsEstimate: 300, searchQuery: 'zzqe2eia inconnu', confidence: 0.3, estimatedKcal: 450 },
  ],
}

/** Mutation GraphQL : jamais envoyée au vrai Nhost en e2e. */
function isMutation(body: string) {
  try {
    const parsed = JSON.parse(body) as { query?: unknown }
    return typeof parsed.query === 'string' && /^\s*mutation\b/.test(parsed.query)
  } catch {
    return false
  }
}

async function mockBackend(page: Page, state: { used: number }) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    if (isMutation(body)) {
      await route.fulfill({ json: { errors: [{ message: 'e2e : écriture bloquée' }] } })
      return
    }
    if (body.includes('GetAiUsageToday')) {
      await route.fulfill({ json: { data: { ai_usage_events_aggregate: { aggregate: { count: state.used } } } } })
      return
    }
    if (body.includes('foods(') && body.includes('e2eia')) {
      const foods = body.includes('riz') ? [RICE_RAW, RICE] : body.includes('poulet') ? [CHICKEN] : []
      await route.fulfill({ json: { data: { foods } } })
      return
    }
    await route.fallback()
  })
  // Fonction Nhost uniquement (pas le module Vite `analyze-meal-text.ts`).
  await page.route((url) => url.pathname.endsWith('/v1/analyze-meal-text'), async (route) => {
    state.used += 1
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ANALYSIS) })
  })
  await page.route(/openfoodfacts\.org|\/api\/off/, (route) => route.fulfill({ json: { products: [], hits: [] } }))
}

test.describe('nutrition — saisie de repas assistée IA', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip e2e auth')
  // Une seule connexion par projet : l'auth Nhost limite les connexions rapprochées.
  test.describe.configure({ mode: 'serial' })

  let page: Page
  const state = { used: 0 }

  test.beforeAll(async ({ browser }, testInfo) => {
    const context = await browser.newContext(testInfo.project.use)
    page = await context.newPage()
    await loginWithLocalAccount(page, account!)
    await mockBackend(page, state)
  })

  test.afterAll(async () => {
    await page?.context().close()
  })

  test('3 analyses restantes : saisie, mention IA et compteur', async () => {
    state.used = 0
    await page.goto('/app/diet/add?mealType=lunch')
    await dismissAccountDialogs(page)
    await page.getByTestId('ai-meal-open').click()

    await expect(page.getByRole('heading', { name: 'Décrire mon repas' })).toBeVisible()
    await expect(page.getByTestId('ai-meal-remaining')).toHaveText('3 analyses restantes aujourd’hui')
    await expect(page.getByText('Ton texte est envoyé à un service d’IA tiers pour analyse.')).toBeVisible()
    await expect(page.getByTestId('ai-meal-analyze')).toBeDisabled()

    await page.locator('#ai-meal-text').fill('150 g de riz, un blanc de poulet et un plat mystère')
    await expect(page.getByTestId('ai-meal-analyze')).toBeEnabled()
    await prepareStablePage(page)
    await expect(page.locator('[data-slot="full-page-dialog"]')).toHaveScreenshot('ai-meal-entry-input.png')
  })

  test('revue : aliments du catalogue, grammes, repli sans correspondance', async () => {
    await page.getByTestId('ai-meal-analyze').click()

    await expect(page.getByRole('heading', { name: 'Vérifie ton repas' })).toBeVisible({ timeout: 20_000 })
    const lines = page.getByTestId('ai-meal-line')
    await expect(lines).toHaveCount(3)

    const rice = lines.nth(0)
    await expect(rice.getByText('Riz e2eia blanc, cuit')).toBeVisible()
    await expect(rice.getByLabel('Grammes de riz')).toHaveValue('150')
    await expect(rice.getByText('195 kcal')).toBeVisible()

    const chicken = lines.nth(1)
    await expect(chicken.getByText('Poulet e2eia, blanc, cuit')).toBeVisible()
    await expect(chicken.getByLabel('Grammes de un blanc de poulet')).toHaveValue('120')
    await expect(chicken.getByText('À vérifier')).toBeVisible()

    const unknown = lines.nth(2)
    await expect(unknown.getByText('Aucun aliment trouvé dans le catalogue.')).toBeVisible()
    await expect(unknown.getByRole('link', { name: 'Créer l’aliment' })).toHaveAttribute('href', /name=plat/)

    await expect(page.getByTestId('ai-meal-add')).toHaveText('Ajouter (2 aliments · 387 kcal)')
    // SPEC-LEGAL-004 : mention « estimation » sous les aliments estimés.
    await expect(page.getByTestId('estimate-notice')).toHaveText(
      'Estimation, ne remplace pas l’avis d’un professionnel de santé.',
    )
    await prepareStablePage(page)
    await expect(page.locator('[data-slot="full-page-dialog"]')).toHaveScreenshot('ai-meal-entry-review.png')

    await rice.getByLabel('Grammes de riz').fill('200')
    await expect(rice.getByText('260 kcal')).toBeVisible()

    await unknown.getByRole('button', { name: 'Saisie rapide' }).click()
    await expect(unknown.getByText('estimation IA')).toBeVisible()
    await expect(page.getByTestId('ai-meal-add')).toHaveText('Ajouter (3 aliments · 902 kcal)')

    await chicken.getByRole('checkbox').click()
    await expect(page.getByTestId('ai-meal-add')).toHaveText('Ajouter (2 aliments · 710 kcal)')

    // Recherche catalogue : champ focalisé à l'ouverture (focus géré, sans autoFocus).
    await rice.getByRole('button', { name: 'Autre aliment' }).click()
    await expect(page.getByRole('heading', { name: 'Choisir un aliment' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Rechercher un aliment' })).toBeFocused()
  })

  test('recherche : « Retour » et Échap ne ferment que la recherche', async () => {
    const touch = Boolean(test.info().project.use.hasTouch)
    const lines = page.getByTestId('ai-meal-line')
    const rice = lines.nth(0)
    const search = page.getByRole('dialog', { name: 'Choisir un aliment' })
    const review = page.getByRole('dialog', { name: 'Vérifie ton repas' })

    // Ouverte en fin de test précédent : « Retour » revient à la revue, saisie conservée.
    await expect(search).toBeVisible()
    const back = search.getByRole('button', { name: 'Retour' })
    // Mobile : vrai appui tactile (chemin pointerdown différé de Radix).
    await (touch ? back.tap() : back.click())
    await expect(search).toBeHidden()
    await expect(review).toBeVisible()
    await expect(lines).toHaveCount(3)
    await expect(rice.getByLabel('Grammes de riz')).toHaveValue('200')
    await expect(page.getByTestId('ai-meal-add')).toHaveText('Ajouter (2 aliments · 710 kcal)')
    await expect(page).toHaveURL(/ai=true/)

    // Échap : seule la couche du dessus (la recherche) se ferme.
    await rice.getByRole('button', { name: 'Autre aliment' }).click()
    await expect(page.getByRole('textbox', { name: 'Rechercher un aliment' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(search).toBeHidden()
    await expect(review).toBeVisible()
    await expect(rice.getByLabel('Grammes de riz')).toHaveValue('200')

    // Puis Échap sur la revue ferme la saisie IA.
    await page.keyboard.press('Escape')
    await expect(review).toBeHidden()
    await expect(page).not.toHaveURL(/ai=true/)
  })

  test('0 analyse restante : bouton désactivé et message de quota', async () => {
    state.used = 3
    await page.goto('/app/diet/add?mealType=lunch&ai=true')
    await dismissAccountDialogs(page)

    await expect(page.getByTestId('ai-meal-remaining')).toHaveText('Plus aucune analyse aujourd’hui')
    await expect(page.getByText('Tu as utilisé tes 3 analyses du jour, reviens demain.')).toBeVisible()
    await page.locator('#ai-meal-text').fill('une pomme')
    await expect(page.getByTestId('ai-meal-analyze')).toBeDisabled()
    await prepareStablePage(page)
    await expect(page.locator('[data-slot="full-page-dialog"]')).toHaveScreenshot('ai-meal-entry-quota.png')
  })

  test('hors ligne : bouton désactivé et explication', async () => {
    state.used = 0
    await page.goto('/app/diet/add?mealType=lunch&ai=true')
    await dismissAccountDialogs(page)
    // Écran chargé avant la coupure : hors ligne, son code ne peut plus être téléchargé.
    await expect(page.locator('#ai-meal-text')).toBeVisible()
    await page.context().setOffline(true)
    try {
      await expect(page.getByText('Hors ligne : l’analyse IA a besoin d’une connexion.', { exact: false })).toBeVisible()
      await page.locator('#ai-meal-text').fill('une pomme')
      await expect(page.getByTestId('ai-meal-analyze')).toBeDisabled()
    } finally {
      await page.context().setOffline(false)
    }
  })
})
