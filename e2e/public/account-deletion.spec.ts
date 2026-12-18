import { expect, test } from '@playwright/test'

import {
  answerSignInFromCachedSession,
  readLocalTestAccount,
  submitLogin,
  suppressTrialReminders,
} from '../helpers/auth'

test.describe('page publique de suppression de compte (Google Play)', () => {
  test('répond 200, explique la procédure et propose les deux voies', async ({ page }) => {
    const response = await page.goto('/legal/suppression-compte')
    expect(response?.status()).toBe(200)

    await expect(
      page.getByRole('heading', { level: 1, name: 'Supprimer son compte RCoach' }),
    ).toBeVisible()
    await expect(page.getByText(/Profil → Compte et sécurité → Aide & légal → Supprimer mon compte/)).toBeVisible()
    await expect(page.getByRole('heading', { name: /Données conservées/ })).toBeVisible()

    await expect(
      page.getByRole('link', { name: 'Me connecter pour supprimer mon compte' }),
    ).toHaveAttribute('href', /\/auth\/login\?returnTo=%2Fapp%2Fprofile%2Fsettings/)
    await expect(
      page.getByRole('link', { name: 'Demander la suppression par email' }),
    ).toHaveAttribute('href', /^mailto:.+subject=Suppression/)
  })

  test('l’alias /suppression-compte redirige vers la page', async ({ page }) => {
    await page.goto('/suppression-compte')
    await expect(page).toHaveURL(/\/legal\/suppression-compte$/)
  })

  test('est liée depuis le centre d’aide et le pied de page', async ({ page }) => {
    await page.goto('/help')
    await page.getByRole('link', { name: 'Supprimer son compte et ses données' }).click()
    await expect(page).toHaveURL(/\/legal\/suppression-compte$/)

    await page.goto('/tarifs')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Suppression de compte' }).click()
    await expect(page).toHaveURL(/\/legal\/suppression-compte$/)
  })

  test('après connexion, mène à l’écran de suppression', async ({ page }) => {
    const account = readLocalTestAccount()
    test.skip(!account, 'compte e2e absent (.local/test-account.md)')
    await suppressTrialReminders(page)
    await answerSignInFromCachedSession(page, account!)

    await page.goto('/legal/suppression-compte')
    await page.getByRole('link', { name: 'Me connecter pour supprimer mon compte' }).click()
    await expect(page).toHaveURL(/\/auth\/login/)
    await submitLogin(page, account!)

    await expect(page).toHaveURL(/\/app\/profile\/settings/, { timeout: 45_000 })
    // Ne jamais cliquer : on vérifie seulement que le bouton est atteignable.
    await expect(page.getByRole('button', { name: 'Supprimer mon compte' })).toBeVisible()
  })
})
