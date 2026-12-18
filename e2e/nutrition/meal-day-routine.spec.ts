import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { blockGraphqlMutations, type CapturedMutation } from '../helpers/graphql-guard'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Journée type du journal alimentaire : copier le repas de la veille (+ annuler),
 * modifier une quantité, lire les macros restantes.
 * Jours anciens + réponses simulées + mutations bloquées : le compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()
const DATE = '2020-01-07'
const PREVIOUS_DATE = '2020-01-06'

function food(id: string, name: string, kcal: number, protein: number, carbs: number, fat: number) {
  return {
    id,
    user_id: null,
    barcode: null,
    name,
    brand: null,
    calories: kcal,
    carbs_g: carbs,
    protein_g: protein,
    fat_g: fat,
    salt_g: null,
    sugar_g: null,
    saturated_fat_g: null,
    serving_size_g: 100,
    serving_label: '100 g',
    source: 'user',
    off_product_id: null,
    created_at: '2020-01-01T00:00:00.000Z',
    updated_at: '2020-01-01T00:00:00.000Z',
  }
}

const RICE = food('00000000-0000-4000-8000-00000000f0a1', 'Riz e2e', 130, 3, 28, 0.3)
const CHICKEN = food('00000000-0000-4000-8000-00000000f0a2', 'Poulet e2e', 120, 23, 0, 2)

type Entry = Record<string, unknown> & { id: string; logged_date: string; meal_type: string }

function entry(id: string, userId: string, date: string, item: ReturnType<typeof food>, grams: number): Entry {
  return {
    id,
    user_id: userId,
    logged_date: date,
    meal_type: 'lunch',
    food_id: item.id,
    custom_name: null,
    quantity_g: grams,
    servings: null,
    calories: (item.calories * grams) / 100,
    carbs_g: (item.carbs_g * grams) / 100,
    protein_g: (item.protein_g * grams) / 100,
    fat_g: (item.fat_g * grams) / 100,
    created_at: `${date}T12:00:00.000Z`,
    updated_at: `${date}T12:00:00.000Z`,
    food: item,
  }
}

/** Journal simulé : la veille a un déjeuner, le jour courant part de `todayEntries`. */
async function mockJournal(page: Page, todayEntries: (userId: string) => Entry[]) {
  const today = new Map<string, Entry>()
  let seeded = false
  let insertCount = 0

  const captured = await blockGraphqlMutations(page, (mutation: CapturedMutation) => {
    if (mutation.name === 'InsertMealLogEntry') {
      const object = mutation.variables.object as Record<string, unknown>
      const source = [RICE, CHICKEN].find((item) => item.id === object.food_id) ?? null
      insertCount += 1
      const inserted: Entry = {
        ...(object as Entry),
        id: `00000000-0000-4000-8000-0000000c0${String(insertCount).padStart(3, '0')}`,
        user_id: 'e2e',
        created_at: `${DATE}T12:00:00.000Z`,
        updated_at: `${DATE}T12:00:00.000Z`,
        food: source,
      }
      today.set(inserted.id, inserted)
      return { insert_meal_log_entries_one: inserted }
    }
    if (mutation.name === 'DeleteMealLogEntry') {
      const id = String(mutation.variables.id)
      today.delete(id)
      return { delete_meal_log_entries_by_pk: { id } }
    }
    if (mutation.name === 'UpdateMealLogEntry') {
      const id = String(mutation.variables.id)
      const updated = { ...today.get(id)!, ...(mutation.variables.changes as Record<string, unknown>) }
      today.set(id, updated as Entry)
      return { update_meal_log_entries_by_pk: updated }
    }
    return undefined
  })

  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as {
      query?: string
      variables?: Record<string, unknown>
    } | null
    const query = body?.query ?? ''
    if (!query.includes('query ListMealLogEntriesForDate')) {
      await route.fallback()
      return
    }
    const userId = String(body?.variables?.userId ?? '')
    const date = String(body?.variables?.date ?? '')
    if (!seeded) {
      seeded = true
      for (const item of todayEntries(userId)) today.set(item.id, item)
    }
    const entries =
      date === PREVIOUS_DATE
        ? [
            entry('00000000-0000-4000-8000-00000000b0a1', userId, PREVIOUS_DATE, RICE, 200),
            entry('00000000-0000-4000-8000-00000000b0a2', userId, PREVIOUS_DATE, CHICKEN, 150),
          ]
        : date === DATE
          ? [...today.values()].map((item) => ({ ...item, user_id: userId }))
          : []
    await route.fulfill({ json: { data: { meal_log_entries: entries } } })
  })

  return captured
}

test.describe('journal alimentaire : journée type', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test('copier le repas de la veille puis annuler', async ({ page }) => {
    const captured = await mockJournal(page, () => [])
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/diet/meals/lunch?date=${DATE}`)

    const copy = page.getByTestId('meal-copy-previous')
    await expect(copy).toBeVisible({ timeout: 30_000 })
    await expect(copy).toHaveText(/Copier le repas de la veille/)
    await expect(page.getByText('2 aliments · 440 kcal')).toBeVisible()

    await copy.click()
    await expect(page.getByText('2 aliments ajoutés')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Riz e2e')).toBeVisible()
    await expect(page.getByText('Poulet e2e')).toBeVisible()

    const inserts = captured.filter((item) => item.name === 'InsertMealLogEntry')
    expect(inserts).toHaveLength(2)
    for (const insert of inserts) {
      expect(insert.variables.object).toMatchObject({ logged_date: DATE, meal_type: 'lunch' })
    }
    expect(inserts.map((item) => (item.variables.object as { quantity_g: number }).quantity_g)).toEqual([
      200, 150,
    ])

    await page.getByRole('button', { name: /Annuler/ }).click()
    await expect(page.getByText('Riz e2e')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.getByText('Poulet e2e')).toHaveCount(0, { timeout: 15_000 })
    await expect
      .poll(() => captured.filter((item) => item.name === 'DeleteMealLogEntry').length)
      .toBe(2)
    await expect(copy).toBeVisible()
  })

  test('modifier une quantité en place, avec confirmation', async ({ page }) => {
    const captured = await mockJournal(page, (userId) => [
      entry('00000000-0000-4000-8000-00000000c0a1', userId, DATE, RICE, 100),
    ])
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/diet/meals/lunch?date=${DATE}`)

    await expect(page.getByText('Riz e2e')).toBeVisible({ timeout: 30_000 })
    // Repas non vide : pas de proposition de copie (évite les doublons).
    await expect(page.getByTestId('meal-copy-previous')).toHaveCount(0)

    await page.getByRole('button', { name: 'Modifier la portion' }).click()
    await expect(page.getByText('Modifiez la quantité de cet aliment.')).toBeVisible()
    await page.getByRole('button', { name: 'Augmenter la quantité' }).click()
    await page.getByRole('button', { name: 'Enregistrer' }).click()

    await expect(page.getByText('Quantité modifiée')).toBeVisible({ timeout: 15_000 })
    const updates = captured.filter((item) => item.name === 'UpdateMealLogEntry')
    expect(updates).toHaveLength(1)
    expect(updates[0].variables.id).toBe('00000000-0000-4000-8000-00000000c0a1')
  })

  test('macros restantes lisibles', async ({ page }) => {
    await mockJournal(page, (userId) => [
      entry('00000000-0000-4000-8000-00000000c0a1', userId, DATE, CHICKEN, 150),
    ])
    await loginWithLocalAccount(page, account!)
    // Même composant que la carte de la journée ; la page repas évite le carrousel de jours.
    await page.goto(`/app/diet/meals/lunch?date=${DATE}`)

    const protein = page.getByTestId('macro-balance-protein')
    await expect(protein).toBeVisible({ timeout: 30_000 })
    await expect(protein).toHaveText(/^(Reste \d+ g|\d+ g en trop|Objectif atteint)$/)
    await expect(
      page.getByRole('progressbar', { name: 'Protéines' }),
    ).toHaveAttribute('aria-valuetext', /34,5 g sur .+ g\. /)
  })
})
