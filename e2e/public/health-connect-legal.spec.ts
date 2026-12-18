import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'

const PATH = '/legal/health-connect'

test.describe('page publique Données Health Connect (Google Play)', () => {
  test('répond 200 avec H1, canonical et les sections attendues', async ({ page }) => {
    const response = await page.goto(PATH)
    expect(response?.status()).toBe(200)

    await expect(page.getByRole('heading', { level: 1, name: 'Données Health Connect' })).toBeVisible()
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://rcoach.fr/legal/health-connect',
    )
    for (const heading of [
      /Données lues et écrites/,
      /Où elles sont stockées/,
      /Qui y a accès/,
      /Retirer votre autorisation/,
      /Supprimer ou exporter/,
    ]) {
      await expect(page.getByRole('heading', { level: 2, name: heading })).toBeVisible()
    }
    await expect(page.getByText(/Profil → Appareils → Santé Connect → Déconnecter/)).toBeVisible()
  })

  test('est liée depuis la politique de confidentialité et le pied de page', async ({ page }) => {
    await page.goto('/legal/privacy')
    await page.getByRole('link', { name: 'Données Health Connect : détail et révocation' }).click()
    await expect(page).toHaveURL(/\/legal\/health-connect$/)

    await page.goto('/tarifs')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Health Connect' }).click()
    await expect(page).toHaveURL(/\/legal\/health-connect$/)
  })

  test('est liée depuis la carte Santé Connect du profil', async ({ page }) => {
    const account = readLocalTestAccount()
    test.skip(!account, 'compte e2e absent (.local/test-account.md)')
    await loginWithLocalAccount(page, account!)

    await page.goto('/app/profile')
    const link = page.getByRole('link', { name: 'Données Health Connect' })
    await expect(link).toBeVisible({ timeout: 30_000 })
    // Dans l'espace connecté, les documents s'ouvrent dans un nouvel onglet (`?from=app`).
    await expect(link).toHaveAttribute('href', /\/legal\/health-connect(\?from=app)?$/)
    const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()])
    await expect(popup).toHaveURL(/\/legal\/health-connect/)
    await expect(
      popup.getByRole('heading', { level: 1, name: 'Données Health Connect' }),
    ).toBeVisible()
  })
})
