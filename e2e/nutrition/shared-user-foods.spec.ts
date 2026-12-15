import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const COMMUNITY_QUERY = 'granolae2ecommu'

const communityFood = {
  id: '00000000-0000-4000-8000-00000000c0f1',
  user_id: '00000000-0000-4000-8000-0000000000aa',
  barcode: null,
  name: 'Granolae2ecommu maison',
  brand: null,
  calories: 450,
  carbs_g: 60,
  protein_g: 10,
  fat_g: 18,
  salt_g: null,
  sugar_g: null,
  saturated_fat_g: null,
  serving_size_g: 100,
  serving_label: '100 g',
  source: 'user',
  off_product_id: null,
  ciqual_code: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

/** Simule un aliment créé par un autre utilisateur (couche « communauté »). */
async function mockCommunityFoodSearch(page: Page) {
  await page.route(/graphql/, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('SearchCommunityFoods') && body.includes(COMMUNITY_QUERY)) {
      await route.fulfill({ json: { data: { foods: [communityFood] } } })
      return
    }
    await route.continue()
  })
  // Pas d'appel OFF live réel pendant le test.
  await page.route(/openfoodfacts\.org|\/api\/off/, (route) =>
    route.fulfill({ json: { products: [], hits: [] } }),
  )
}

/** Modales liées au compte de test (rappel d'essai…) : hors périmètre du test. */
async function dismissAccountDialogs(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined)
  const later = page.getByRole('button', { name: 'Plus tard' })
  const shown = await later
    .waitFor({ state: 'visible', timeout: 3_000 })
    .then(() => true)
    .catch(() => false)
  if (shown) {
    await later.click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
}

test.describe('nutrition — aliments partagés', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip e2e auth')
  // Une seule connexion par projet : l'auth Nhost limite les connexions rapprochées.
  test.describe.configure({ mode: 'serial' })

  let page: Page

  test.beforeAll(async ({ browser }, testInfo) => {
    const context = await browser.newContext(testInfo.project.use)
    page = await context.newPage()
    await loginWithLocalAccount(page, account!)
    await mockCommunityFoodSearch(page)
  })

  test.afterAll(async () => {
    await page?.context().close()
  })

  test('la recherche affiche un aliment de la communauté avec son badge', async () => {
    await page.goto('/app/diet/add?mealType=lunch')
    await dismissAccountDialogs(page)
    await page.locator('#food-search').fill(COMMUNITY_QUERY)

    await expect(page.getByText('Granolae2ecommu maison')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('food-search-community-badge')).toHaveText(
      'Ajouté par la communauté',
    )
  })

  test('le formulaire de création annonce le partage', async () => {
    await page.goto('/app/diet/foods/new?mealType=lunch')
    const notice = page.getByTestId('food-sharing-notice')
    await expect(notice).toHaveText(
      'Les aliments créés sont partagés avec tous les utilisateurs RCoach.',
    )
    await dismissAccountDialogs(page)
    await prepareStablePage(page)
    await expect(notice.locator('xpath=..')).toHaveScreenshot('diet-food-new-sharing-notice.png')
  })
})
