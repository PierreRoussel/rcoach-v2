import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'

const account = readLocalCoachTestAccount()

/**
 * P2-05 — section « Espace coach » des paramètres : le retour en athlète seul
 * est bloqué tant que des clients sont actifs (garde-fou serveur anticipé).
 * Ne confirme jamais le changement de rôle (compte de test partagé).
 */
test.describe('paramètres : repasser de coach à athlète', () => {
  test.skip(!account, 'Pas de compte coach dans .local/test-account.md')

  test('le bouton respecte le garde-fou clients actifs', async ({ page }) => {
    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/app/profile/settings')

    const section = page.getByTestId('coach-role-section')
    await expect(section).toBeVisible({ timeout: 20_000 })
    // P1-12 : préférence email coach visible (non modifiée : compte partagé).
    await expect(section.getByLabel('Email quand un client accepte ou quitte')).toBeVisible()
    const button = section.getByRole('button', { name: 'Repasser en athlète seul' })
    // Le bouton est aussi désactivé pendant le chargement : attendre l'état résolu
    // (lien « Gérer mes clients » si bloqué, bouton actif sinon).
    const manageClients = section.getByRole('link', { name: 'Gérer mes clients' })
    await expect(manageClients.or(button.and(page.locator(':enabled')))).toBeVisible({ timeout: 20_000 })
    const blocked = await manageClients.count()
    if (blocked > 0) {
      await expect(button).toBeDisabled()
      await expect(section.getByRole('link', { name: 'Gérer mes clients' })).toBeVisible()
    } else {
      await button.click()
      const dialog = page.getByRole('alertdialog')
      await expect(dialog).toContainText('Quitter l’espace coach ?')
      await dialog.getByRole('button', { name: 'Annuler' }).click()
      await expect(section).toBeVisible()
    }
  })
})
