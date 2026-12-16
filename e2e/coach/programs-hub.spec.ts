import { test, expect } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach programmes hub', () => {
  test('une seule action de création de programme et onglet modèles coach', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { name: 'Programmes', level: 1 })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Nouveau programme' })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Chez vos clients' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Brouillons à attribuer' })).toBeVisible()

    await page.getByRole('tab', { name: /Modèles de séance/ }).click()
    await expect(page).toHaveURL(/tab=modeles/)
    await expect(page.getByRole('heading', { name: 'Bibliothèque de séances' })).toBeVisible()

    await page.getByRole('button', { name: 'Nouveau modèle de séance' }).click()
    await expect(page.getByRole('heading', { name: 'Créer un modèle' })).toBeVisible()
  })

  test('Nouveau programme ouvre l’éditeur unifié', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs')
    await page.getByRole('link', { name: 'Nouveau programme' }).click()
    await expect(page).toHaveURL(/\/coach\/programs\/new/)
  })

  test('l’éditeur de modèle s’ouvre en grande modale avec nom éditable et schéma musculaire', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await page.setViewportSize({ width: 1440, height: 900 })
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs?tab=modeles')
    await prepareStablePage(page)

    const editButtons = page.getByRole('button', { name: /Modifier/ })
    test.skip((await editButtons.count()) === 0, 'Aucun modèle coach à modifier')
    await editButtons.first().click()

    const dialog = page.getByTestId('template-editor-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Nom du modèle')).toBeEditable()
    await expect(dialog.getByTestId('template-muscle-map')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toBeVisible()
  })
})
