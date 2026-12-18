import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'

const coachAccount = readLocalCoachTestAccount()

function isMobile(page: Page) {
  return (page.viewportSize()?.width ?? 1280) < 768
}

/** Navigation coach : libellés français partagés, page courante annoncée, déconnexion sur mobile. */
test.describe('navigation de l’espace coach', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('libellés français, page active et déconnexion accessible', async ({ page }) => {
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/analytics')

    await expect(page.getByRole('heading', { name: 'Statistiques', level: 1 })).toBeVisible({
      timeout: 30_000,
    })
    // Titre d'onglet propre à la page (WCAG 2.4.2).
    await expect(page).toHaveTitle('Statistiques · Espace coach — RCoach')
    const nav = page.getByRole('navigation', { name: 'Navigation coach' }).filter({ visible: true })
    await expect(nav).toHaveCount(1)
    await expect(nav).not.toContainText('Dashboard')
    await expect(nav).not.toContainText('Analytics')
    await expect(nav.getByRole('link', { name: 'Statistiques' })).toHaveAttribute('aria-current', 'page')
    await expect(nav.getByRole('link', { name: 'Clients' })).not.toHaveAttribute('aria-current', 'page')

    await nav.getByRole('link', { name: 'Clients' }).click()
    await expect(page).toHaveTitle('Clients · Espace coach — RCoach')
    await expect(nav.getByRole('link', { name: 'Clients' })).toHaveAttribute('aria-current', 'page')

    if (isMobile(page)) {
      await expect(nav.getByRole('link', { name: 'Accueil' })).toBeVisible()
      // En-tête (thème + Vue athlète + menu) sans débordement horizontal.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(0)
      await expect(page.getByRole('link', { name: 'Vue athlète' }).filter({ visible: true })).toBeVisible()
      // Une seule entrée « Aide » sur mobile : dans le menu du compte, pas en double dans l'en-tête.
      await expect(
        page.locator('header').getByRole('link', { name: /aide/i }).filter({ visible: true }),
      ).toHaveCount(0)
      await page.getByRole('button', { name: 'Menu du compte' }).click()
      const drawer = page.getByRole('dialog', { name: 'Mon compte' })
      await expect(drawer).toBeVisible()
      await expect(drawer.getByTestId('coach-menu-help')).toHaveAttribute('href', /\/help\/coach/)
      await drawer.getByRole('button', { name: 'Déconnexion' }).click()
    } else {
      await expect(nav.getByRole('link', { name: 'Tableau de bord' })).toBeVisible()
      // Page active : libellé en brand-accent (contraste AA), pas en champagne CTA.
      const activeColor = await nav
        .getByRole('link', { name: 'Clients' })
        .evaluate((element) => getComputedStyle(element).color)
      const brandAccent = await page.evaluate(() => {
        const probe = document.createElement('span')
        probe.className = 'text-brand-accent'
        document.body.append(probe)
        const color = getComputedStyle(probe).color
        probe.remove()
        return color
      })
      expect(activeColor).toBe(brandAccent)
      await page.getByRole('button', { name: 'Déconnexion' }).click()
    }
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 30_000 })
  })
})
