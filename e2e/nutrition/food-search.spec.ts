import { test, expect, type Page, type Route } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'
import { expectTouchTarget } from '../helpers/a11y'

const account = readLocalTestAccount()

/** Requête sans aucun aliment en base. */
const NO_RESULT_QUERY = 'zqxwkjvbe2e'

/** Pas d'appel OFF live réel : seul le catalogue RCoach (Hasura) est interrogé. */
async function mockOffLive(page: Page) {
  await page.route(/openfoodfacts\.org|\/api\/off/, (route) =>
    route.fulfill({ json: { products: [], hits: [] } }),
  )
}

test.describe('nutrition — recherche d’aliments', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip e2e auth')
  // Une seule connexion par projet : l'auth Nhost limite les connexions rapprochées.
  test.describe.configure({ mode: 'serial' })

  let page: Page

  test.beforeAll(async ({ browser }, testInfo) => {
    const context = await browser.newContext(testInfo.project.use)
    page = await context.newPage()
    await loginWithLocalAccount(page, account!)
    await mockOffLive(page)
  })

  test.afterAll(async () => {
    await page?.context().close()
  })

  test('« œuf » trouve les œufs CIQUAL (motif replié « oeuf »)', async () => {
    await page.goto('/app/diet/add?mealType=breakfast')
    await dismissAccountDialogs(page)

    const ciqualResponse = page.waitForResponse(
      (response) =>
        /graphql/.test(response.url()) &&
        (response.request().postData() ?? '').includes('SearchCiqualFoods'),
      { timeout: 20_000 },
    )
    await page.locator('#food-search').fill('œuf')

    const body = (await (await ciqualResponse).json()) as {
      errors?: unknown
      data?: { prefixMatches: { name: string }[]; containsMatches: { name: string }[] }
    }
    expect(body.errors).toBeUndefined()
    const candidates = [...body.data!.prefixMatches, ...body.data!.containsMatches]
    expect(candidates.length).toBeGreaterThan(0)

    const firstResult = page.locator('button[title]').filter({ hasText: /oeuf|œuf/i }).first()
    await expect(firstResult).toBeVisible({ timeout: 20_000 })
    await expect(firstResult).toHaveAttribute('title', /^(oeuf|œuf)/i)
    // Noms CIQUAL raccourcis : l'état de cuisson reste visible en puce.
    await expect(page.getByTestId('food-cooking-state').first()).toBeVisible()
  })

  /**
   * Catalogue générique RCoach (migrations 1766209100000-2). La migration n'est pas
   * appliquée sur l'environnement Nhost des e2e (aucune migration appliquée à distance
   * depuis une branche) : la requête `SearchRcoachFoods` est simulée avec une ligne du
   * seed. Les autres requêtes vont au vrai Hasura, ce qui vérifie aussi que la recherche
   * reste fonctionnelle à côté de cette couche.
   */
  test('« whey » renvoie la whey générique RCoach (requête catalogue simulée)', async () => {
    const whey = {
      id: '00000000-0000-4000-8000-0000000e2e01',
      user_id: null,
      barcode: null,
      name: 'Whey concentrée, poudre nature (protéine de lactosérum)',
      brand: null,
      calories: 390,
      carbs_g: 8,
      protein_g: 75,
      fat_g: 6,
      salt_g: 0.5,
      sugar_g: 6,
      saturated_fat_g: 3.5,
      serving_size_g: 30,
      serving_label: 'dose',
      source: 'rcoach',
      off_product_id: null,
      ciqual_code: null,
      created_at: '2026-12-18T00:00:00Z',
      updated_at: '2026-12-18T00:00:00Z',
    }
    const mockRcoachCatalog = (route: Route) => {
      if (!(route.request().postData() ?? '').includes('SearchRcoachFoods')) {
        return route.fallback()
      }
      return route.fulfill({ json: { data: { prefixMatches: [whey], containsMatches: [whey] } } })
    }
    await page.route(/graphql/, mockRcoachCatalog)

    try {
      await page.goto('/app/diet/add?mealType=snack')
      await dismissAccountDialogs(page)
      await page.locator('#food-search').fill('whey')

      const result = page.locator('button[title]').filter({ hasText: 'Whey concentrée' }).first()
      await expect(result).toBeVisible({ timeout: 20_000 })
      await expect(result).toHaveAttribute('title', whey.name)
      await expect(result.getByTestId('food-search-rcoach-badge')).toHaveText(
        'Générique RCoach · valeurs moyennes',
      )
      // Portion usuelle de la fiche : 1 dose de 30 g.
      await expect(result).toContainText('30 g · 117 kcal')

      // Étoile favori et « + » : icônes de 32 px, zone tactile étendue à 44 px.
      const row = result.locator('..')
      const favorite = row.getByTestId('food-search-favorite')
      await expect(favorite).toHaveAccessibleName(/aux favoris|des favoris/)
      expect((await favorite.boundingBox())!.width).toBeLessThan(40)
      await expectTouchTarget(favorite)
      await expectTouchTarget(row.getByRole('button', { name: /^Ajouter Whey concentrée, / }))
    } finally {
      await page.unroute(/graphql/, mockRcoachCatalog)
    }
  })

  test('choix de portion : options lisibles en entier, cibles de 44 px', async () => {
    await page.goto('/app/diet/add?mealType=lunch')
    await dismissAccountDialogs(page)
    await page.locator('#food-search').fill('riz cuit')
    const result = page.locator('button[title]').filter({ hasText: /riz/i }).first()
    await expect(result).toBeVisible({ timeout: 20_000 })
    await result.click()

    const sheet = page.getByRole('dialog')
    const quantity = sheet.locator('label[for="portion-quantity"]')
    await expect(quantity).toBeVisible()
    const options = sheet.getByRole('radio')
    expect(await options.count()).toBeGreaterThan(1)
    for (const option of await options.all()) {
      // Aucun libellé tronqué par la répartition en largeurs égales.
      const clipped = await option.evaluate((element) => element.scrollWidth - element.clientWidth)
      expect(clipped).toBeLessThanOrEqual(1)
      expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      await expect(option).not.toHaveText(/(\d+) g \(\1 g\)/)
    }
    await options.last().click()
    await expect(quantity).toHaveText(/^(Quantité \(g\)|Nombre de portions · .+)$/)
    await page.keyboard.press('Escape')
  })

  test('aucun résultat → « Créer « … » » préremplit la création', async () => {
    await page.goto('/app/diet/add?mealType=lunch')
    await dismissAccountDialogs(page)
    await page.locator('#food-search').fill(NO_RESULT_QUERY)

    await expect(page.getByRole('heading', { name: 'Aucun aliment trouvé' })).toBeVisible({
      timeout: 20_000,
    })
    const create = page.getByTestId('food-search-create-from-query')
    await expect(create).toHaveText(`Créer « ${NO_RESULT_QUERY[0]!.toUpperCase()}${NO_RESULT_QUERY.slice(1)} »`)

    await prepareStablePage(page)
    await expect(create.locator('xpath=../..')).toHaveScreenshot('diet-add-no-result-create.png')

    await create.click()
    await expect(page).toHaveURL(/\/app\/diet\/foods\/new\?.*name=Zqxwkjvbe2e/)
    await expect(page.locator('#name')).toHaveValue('Zqxwkjvbe2e')
  })
})
