import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'

const account = readLocalTestAccount()

/**
 * Le profil n'est plus un onglet : il s'ouvre depuis l'avatar des en-têtes,
 * et l'onglet Social (amis, coach) prend sa place dans la navigation basse.
 */
test.describe('profil via avatar et onglet Social', () => {
  test.skip(!account, 'Pas de compte dans .local/test-account.md')

  test('l’avatar ouvre le profil, la nav propose Social', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.waitForURL(/\/app\/?$/, { timeout: 45_000 })
    await dismissAccountDialogs(page)

    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    await expect(nav.getByRole('link', { name: 'Social' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Profil' })).toHaveCount(0)

    await page.getByRole('link', { name: 'Ouvrir mon profil' }).click()
    await expect(page).toHaveURL(/\/app\/profile\/?$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Profil' })).toBeVisible()
    // Le profil n'appartient à aucun onglet.
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(0)
    // Amis et coach ont quitté le profil pour l'onglet Social.
    await expect(page.getByRole('heading', { name: 'Mes amis' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Retour' }).click()
    await expect(page).toHaveURL(/\/app\/?$/)

    await nav.getByRole('link', { name: 'Social' }).click()
    await expect(page).toHaveURL(/\/app\/friends\/?$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Social' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Social' })).toHaveAttribute('aria-current', 'page')
    // Social s'ouvre sur le fil ; amis et coach sont dans « Mon cercle ».
    await expect(page.getByTestId('social-tab-fil')).toHaveAttribute('aria-selected', 'true')
    await page.getByTestId('social-tab-cercle').click()
    await expect(page).toHaveURL(/\/app\/friends\?tab=cercle$/)
    await expect(page.getByRole('heading', { name: 'Mes amis' })).toBeVisible()
    await expect(page.getByTestId('claim-coach-invite-card')).toBeVisible()

    // Depuis Social aussi, l'avatar mène au profil.
    await page.getByRole('link', { name: 'Ouvrir mon profil' }).click()
    await expect(page).toHaveURL(/\/app\/profile\/?$/)
  })
})
