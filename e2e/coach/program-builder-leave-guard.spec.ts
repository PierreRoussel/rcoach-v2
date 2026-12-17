import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

function isNarrow(page: Page) {
  return (page.viewportSize()?.width ?? 1280) < 1024
}

/** Pose une séance du premier modèle coach sur le jour sélectionné. */
async function placeOneSession(page: Page) {
  await loginWithLocalCoachAccount(page, coachAccount!)
  await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
  await page.goto('/coach/programs/new')
  await prepareStablePage(page)
  await expect(page.getByRole('heading', { name: 'Nouveau programme' })).toBeVisible()

  if (isNarrow(page)) {
    await page.getByRole('button', { name: 'Ajouter une séance' }).click()
    await expect(page.getByRole('dialog', { name: 'Bibliothèque' })).toBeVisible()
  }
  // Onglet « Toutes » = modèles du coach (le catalogue importerait un modèle en base).
  const addButtons = page.getByRole('button', { name: /^Ajouter .+ au jour$/ })
  await expect(
    addButtons.first().or(page.getByText('Aucun modèle. Créez-en un avec le bouton Créer.')),
  ).toBeVisible({ timeout: 30_000 })
  test.skip((await addButtons.count()) === 0, 'Aucun modèle coach sur le compte de test')
  await addButtons.first().click()
  if (isNarrow(page)) {
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Bibliothèque' })).toHaveCount(0)
  }
  await expect(page.getByRole('button', { name: 'Retirer la séance' }).first()).toBeVisible({
    timeout: 15_000,
  })
}

/**
 * Création de programme : les séances posées sont en mémoire jusqu'à la publication.
 * Quitter la page demande confirmation (« Rester » garde le travail).
 */
test.describe('builder de programme — garde de sortie', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('quitter avec des séances non publiées demande confirmation', async ({ page }) => {
    await placeOneSession(page)

    // Navigation coach (sidebar desktop ou barre du bas mobile).
    const clientsLink = page.getByRole('link', { name: 'Clients', exact: true }).filter({ visible: true })
    await clientsLink.first().click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog.getByRole('heading', { name: 'Quitter sans publier ?' })).toBeVisible()
    await expect(dialog).toContainText('sera perdue')

    await dialog.getByRole('button', { name: 'Rester' }).click()
    await expect(page).toHaveURL(/\/coach\/programs\/new/)
    await expect(page.getByRole('button', { name: 'Retirer la séance' }).first()).toBeVisible()

    await clientsLink.first().click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Quitter' }).click()
    await expect(page).toHaveURL(/\/coach\/clients$/)
  })

  test('retirer une séance propose « Annuler » dans un toast', async ({ page }) => {
    await placeOneSession(page)
    test.skip(
      (await page.locator('section[aria-label^="Notifications"]').count()) === 0,
      'Toaster global non monté sur /coach dans cette branche',
    )
    const remove = page.getByRole('button', { name: 'Retirer la séance' })
    await remove.first().click()
    await expect(remove).toHaveCount(0)
    const toast = page.locator('[data-sonner-toast]').filter({ hasText: 'Séance retirée' })
    await expect(toast).toBeVisible()
    await toast.getByRole('button', { name: 'Annuler' }).click()
    await expect(remove.first()).toBeVisible()
  })
})
