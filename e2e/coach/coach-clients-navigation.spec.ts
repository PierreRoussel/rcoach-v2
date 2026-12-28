import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { LEA_ID, mockCoachPortfolio } from '../helpers/coach-activity-portfolio'

const coachAccount = readLocalCoachTestAccount()

/** Page Clients : toute la ligne ouvre la fiche, le coach y trouve aussi son propre profil. */
test.describe('page Clients — accès aux fiches', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test.beforeEach(async ({ page }) => {
    await mockCoachPortfolio(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')
  })

  test('un clic hors du nom ouvre la fiche, le retour revient à la liste', async ({ page }) => {
    const row = page.getByTestId('coach-client-row').filter({ hasText: 'Léa Martin' })
    await expect(row).toBeVisible({ timeout: 30_000 })
    // Coin haut gauche de la ligne : ni le nom, ni un bouton.
    await row.click({ position: { x: 6, y: 6 } })
    await expect(page).toHaveURL(new RegExp(`/coach/clients/${LEA_ID}$`))
    await page.getByRole('main').getByRole('link', { name: 'Clients', exact: true }).click()
    await expect(page).toHaveURL(/\/coach\/clients$/)
  })

  test('les actions de la ligne n’ouvrent pas la fiche', async ({ page }) => {
    const row = page.getByTestId('coach-client-row').filter({ hasText: 'Léa Martin' })
    await row.getByRole('button', { name: 'Archiver' }).click({ timeout: 30_000 })
    await expect(page.getByRole('alertdialog')).toContainText('Archiver Léa Martin ?')
    await expect(page).toHaveURL(/\/coach\/clients$/)
  })

  test('le coach ouvre son propre profil', async ({ page }) => {
    const self = page.getByTestId('coach-self-row')
    await expect(self).toContainText('Mon profil sportif', { timeout: 30_000 })
    await self.click()
    await expect(page).toHaveURL(/\/coach\/clients\/[0-9a-f-]{36}$/)
    await expect(page).not.toHaveURL(new RegExp(LEA_ID))
  })
})
