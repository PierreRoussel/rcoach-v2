import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'

const coachAccount = readLocalCoachTestAccount()

function isMobile(page: Page) {
  return (page.viewportSize()?.width ?? 1280) < 768
}

async function activeElementSummary(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    return {
      tag: el?.tagName ?? null,
      id: el?.id ?? null,
      text: el?.textContent?.trim() ?? null,
      inMain: Boolean(el?.closest('#coach-main')),
    }
  })
}

/** Navigation clavier de l'espace coach : lien d'évitement, focus après navigation, Échap. */
test.describe('espace coach au clavier', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('le lien « Aller au contenu » est le premier arrêt et mène au contenu', async ({ page }) => {
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')
    await expect(page.getByRole('heading', { name: 'Clients', level: 1 })).toBeVisible({ timeout: 30_000 })

    await page.keyboard.press('Tab')
    const skipLink = page.getByRole('link', { name: 'Aller au contenu' })
    await expect(skipLink).toBeFocused()
    await expect(skipLink).toBeVisible()

    await page.keyboard.press('Enter')
    await expect(page.locator('#coach-main')).toBeFocused()
    // L'URL du routeur ne reçoit pas de fragment.
    expect(new URL(page.url()).hash).toBe('')
  })

  test('après un changement de page, le focus passe sur le titre de la page', async ({ page }) => {
    test.skip(isMobile(page), 'Barre latérale coach : desktop uniquement')
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')
    await expect(page.getByRole('heading', { name: 'Clients', level: 1 })).toBeVisible({ timeout: 30_000 })

    const nav = page.getByRole('navigation', { name: 'Navigation coach' }).filter({ visible: true })
    const statsLink = nav.getByRole('link', { name: 'Statistiques' })
    await statsLink.focus()
    await page.keyboard.press('Enter')

    await expect(page.getByRole('heading', { name: 'Statistiques', level: 1 })).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(async () => activeElementSummary(page), { timeout: 5_000 })
      .toMatchObject({ tag: 'H1', inMain: true, text: 'Statistiques' })
  })

  test('Échap ferme la modale et rend le focus au bouton qui l’a ouverte', async ({ page }) => {
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs?tab=modeles')

    const trigger = page.getByRole('button', { name: 'Copier depuis mes séances' })
    await expect(trigger).toBeVisible({ timeout: 30_000 })
    await trigger.focus()
    await page.keyboard.press('Enter')

    const dialog = page.getByRole('dialog', { name: 'Copier depuis mes séances' })
    await expect(dialog).toBeVisible()
    // Bouton de fermeture annoncé en français.
    await expect(dialog.getByRole('button', { name: 'Fermer' })).toBeAttached()

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
  })
})
