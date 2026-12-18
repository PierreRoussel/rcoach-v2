import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL, waitForNetworkQuiet, waitForStableBox } from '../helpers/stable'

/**
 * Journal d'un repas : balayer un aliment le supprime en refermant la ligne (pas de saut).
 * Jour ancien et réponses simulées : le compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()
const DATE = '2020-01-06'
const ENTRY_ID = '00000000-0000-4000-8000-00000000e2e1'

async function swipeDeleteScenario(page: Page, { reducedMotion }: { reducedMotion: boolean }) {
  let deleted = false
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as {
      query?: string
      variables?: Record<string, unknown>
    } | null
    const query = body?.query ?? ''
    if (query.includes('query ListMealLogEntriesForDate')) {
      const userId = String(body?.variables?.userId ?? '')
      const entries = deleted
        ? []
        : [
            {
              id: ENTRY_ID,
              user_id: userId,
              logged_date: DATE,
              meal_type: 'lunch',
              food_id: null,
              custom_name: 'Pomme e2e',
              quantity_g: null,
              servings: 1,
              calories: 80,
              carbs_g: 20,
              protein_g: 0,
              fat_g: 0,
              created_at: '2020-01-06T12:00:00.000Z',
              updated_at: '2020-01-06T12:00:00.000Z',
              food: null,
            },
          ]
      await route.fulfill({ json: { data: { meal_log_entries: entries } } })
      return
    }
    if (query.includes('mutation DeleteMealLogEntry')) {
      // Réponse un peu lente : la ligne doit rester refermée pendant l'attente.
      await new Promise((resolve) => setTimeout(resolve, 600))
      deleted = true
      await route.fulfill({ json: { data: { delete_meal_log_entries_by_pk: { id: ENTRY_ID } } } })
      return
    }
    await route.fallback()
  })

  await loginWithLocalAccount(page, account!)
  await page.goto(`/app/diet/meals/lunch?date=${DATE}`)

  const row = page.getByText('Pomme e2e')
  await expect(row).toBeVisible({ timeout: 30_000 })
  // Laisse finir le chargement et les entrées animées de la page (sinon la ligne bouge
  // sous le doigt et le balayage ne la vise plus).
  await waitForNetworkQuiet(page)
  await waitForStableBox(row, { samples: 5 })
  const box = await row.boundingBox()
  if (!box) throw new Error('ligne introuvable')

  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width, y)
  await page.mouse.down()
  await page.mouse.move(box.x + 120, y, { steps: 8 })
  await page.mouse.move(box.x - 260, y, { steps: 8 })
  await page.mouse.up()

  // Animation : ligne refermée pendant la suppression ; reduced-motion : aucune fermeture animée.
  await expect(page.locator('[data-collapsing="true"]')).toHaveCount(reducedMotion ? 0 : 1)
  await expect(page.getByText('Pomme e2e')).toHaveCount(0, { timeout: 10_000 })
  await expect(page.getByText('Aliment supprimé')).toBeVisible()
}

test.describe('repas : suppression par balayage', () => {
  test.skip(!account, 'Pas de .local/test-account.md')
  test.use({ viewport: { width: 390, height: 844 } })

  test('la ligne se referme puis disparaît', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await swipeDeleteScenario(page, { reducedMotion: false })
  })

  test('reduced-motion : suppression directe, sans fermeture animée', async ({ page }) => {
    await swipeDeleteScenario(page, { reducedMotion: true })
  })
})
