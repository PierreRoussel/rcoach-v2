import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Pastilles nutrition : recherche, fiche de portion et repas. Catalogue et repas simulés
 * (valeurs figées, jour ancien) : le compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()
const DATE = '2020-01-07'

const SKYR = {
  id: '00000000-0000-4000-8000-0000000e2e11',
  user_id: null,
  barcode: null,
  name: 'Skyr e2e',
  brand: null,
  calories: 63,
  carbs_g: 4,
  protein_g: 10.5,
  fat_g: 0.2,
  salt_g: 0.1,
  sugar_g: 4,
  saturated_fat_g: 0.1,
  serving_size_g: 100,
  serving_label: '100 g',
  source: 'rcoach',
  off_product_id: null,
  ciqual_code: null,
  created_at: '2026-12-18T00:00:00Z',
  updated_at: '2026-12-18T00:00:00Z',
}
const CHEESE = {
  ...SKYR,
  id: '00000000-0000-4000-8000-0000000e2e12',
  name: 'Comté e2e',
  calories: 418,
  carbs_g: 1,
  protein_g: 27,
  fat_g: 34,
  salt_g: 0.8,
  sugar_g: 0,
  saturated_fat_g: 21,
}
/** Fiche incomplète : aucune pastille. */
const UNKNOWN = {
  ...SKYR,
  id: '00000000-0000-4000-8000-0000000e2e13',
  name: 'Pain e2e',
  calories: 265,
  carbs_g: 52,
  protein_g: 9,
  fat_g: 1.5,
  salt_g: null,
  sugar_g: null,
  saturated_fat_g: null,
}

async function mockFoods(page: Page) {
  await page.route(/openfoodfacts\.org|\/api\/o(ff|pen-food-facts)/, (route) =>
    route.fulfill({ json: { products: [], hits: [] } }),
  )
  await page.route(NHOST_GRAPHQL_URL, (route) => {
    const body = route.request().postDataJSON() as {
      query?: string
      variables?: Record<string, unknown>
    } | null
    const query = body?.query ?? ''
    if (query.includes('SearchRcoachFoods')) {
      const foods = [SKYR, CHEESE, UNKNOWN]
      return route.fulfill({ json: { data: { prefixMatches: foods, containsMatches: foods } } })
    }
    if (query.includes('query ListMealLogEntriesForDate')) {
      const entry = (id: string, food: typeof SKYR | null) => ({
        id,
        user_id: String(body?.variables?.userId ?? ''),
        logged_date: DATE,
        meal_type: 'lunch',
        food_id: food?.id ?? null,
        custom_name: food ? null : 'Ajout rapide e2e',
        quantity_g: food ? 100 : null,
        servings: food ? null : 1,
        calories: food?.calories ?? 300,
        carbs_g: food?.carbs_g ?? 0,
        protein_g: food?.protein_g ?? 0,
        fat_g: food?.fat_g ?? 0,
        created_at: '2020-01-07T12:00:00.000Z',
        updated_at: '2020-01-07T12:00:00.000Z',
        food,
      })
      return route.fulfill({
        json: {
          data: {
            meal_log_entries: [
              entry('00000000-0000-4000-8000-0000000e2e21', CHEESE),
              entry('00000000-0000-4000-8000-0000000e2e22', null),
            ],
          },
        },
      })
    }
    return route.fallback()
  })
}

test.describe('nutrition — pastilles sur les aliments', () => {
  test.skip(!account, 'Pas de compte de test — skip e2e auth')

  test('recherche, fiche de portion et repas affichent les points marquants', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await mockFoods(page)

    await page.goto(`/app/diet/add?mealType=lunch&date=${DATE}`)
    await dismissAccountDialogs(page)
    await page.locator('#food-search').fill('e2e')

    const result = (name: string) => page.locator('button[title]').filter({ hasText: name })
    await expect(result('Skyr e2e').getByTestId('food-insights')).toHaveText(
      'Bonne source de protéines',
      { timeout: 20_000 },
    )
    // Deux pastilles au plus dans la liste, les atouts d'abord.
    await expect(result('Comté e2e').getByTestId('food-insights').locator('span')).toHaveText([
      'Bonne source de protéines',
      'Riche en gras saturés',
    ])
    await expect(result('Pain e2e')).toBeVisible()
    await expect(result('Pain e2e').getByTestId('food-insights')).toHaveCount(0)

    // Fiche de portion : sucres et gras saturés déjà chiffrés, pas répétés.
    await result('Comté e2e').click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByTestId('food-insights').locator('span')).toHaveText([
      'Bonne source de protéines',
    ])
    await expect(sheet.getByText('Gras saturés 21 g / 100 g')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await page.goto(`/app/diet/meals/lunch?date=${DATE}`)
    await expect(page.getByText('Ajout rapide e2e')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('food-insights')).toHaveCount(1)
    await expect(page.getByTestId('food-insights').getByText('Protéines', { exact: true })).toBeVisible()
  })
})
