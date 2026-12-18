import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'

/**
 * Scanner code-barres : « Saisir le code » permet de taper les chiffres quand la
 * caméra est refusée ou l'étiquette illisible. Produit inconnu → création d'aliment.
 */
const account = readLocalTestAccount()

/** EAN-13 valide (préfixe 200, usage interne). Selon la base : produit connu ou à créer. */
const BARCODE = '2000000000008'

test.describe('scanner : saisie manuelle du code', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip scanner')
  test.use({ viewport: { width: 390, height: 844 } })

  test('code invalide refusé, code valide → aliment trouvé ou à créer', async ({ page }) => {
    await page.route(/openfoodfacts\.org|\/api\/off/, (route) =>
      route.fulfill({ status: 404, json: { status: 0, product: null, products: [], hits: [] } }),
    )
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/diet/add?mealType=breakfast')
    await dismissAccountDialogs(page)

    await page.getByRole('button', { name: 'Scanner', exact: true }).click()
    const manual = page.getByTestId('barcode-manual-entry')
    await expect(manual).toBeVisible({ timeout: 15_000 })
    await manual.click()

    const input = page.getByLabel('Code-barres')
    // Champ focalisé dès l'ouverture de la saisie manuelle.
    await expect(input).toBeFocused()
    await input.fill('123')
    await page.getByRole('button', { name: 'Valider' }).click()
    await expect(page.getByText('Saisissez les 8 à 14 chiffres sous le code-barres.')).toBeVisible()

    await input.fill(`${BARCODE.slice(0, 1)} ${BARCODE.slice(1, 7)} ${BARCODE.slice(7)}`)
    await page.getByRole('button', { name: 'Valider' }).click()

    // Le scanner se ferme et le code suit le même chemin qu'un scan caméra.
    await expect(input).toHaveCount(0)
    const portionPicker = page.getByText('Choisissez la quantité à ajouter.')
    const createPage = page.getByRole('heading', { name: 'Nouvel aliment' })
    await expect(portionPicker.or(createPage)).toBeVisible({ timeout: 20_000 })
    if (await createPage.isVisible()) {
      await expect(page).toHaveURL(new RegExp(`barcode=${BARCODE}`))
    }
  })
})
