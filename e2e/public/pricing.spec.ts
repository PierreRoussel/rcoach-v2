import { expect, test } from '@playwright/test'

import { expectNoHeadingSkip } from '../helpers/seo-structure'
import { prepareStablePage } from '../helpers/stable'

test.describe('tarifs : cartes, bascule annuelle et rassurance', () => {
  test('cartes Gratuit et Premium en H2, sans saut de niveau', async ({ page }) => {
    await page.goto('/tarifs')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 2, name: 'Gratuit', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Premium', exact: true })).toBeVisible()
    await expectNoHeadingSkip(page)
  })

  test('annuel par défaut avec prix mensuel équivalent, bascule vers le mensuel', async ({ page }) => {
    await page.goto('/tarifs')
    await prepareStablePage(page)

    const annual = page.getByRole('button', { name: /Annuel/ })
    await expect(annual).toHaveAttribute('aria-pressed', 'true')
    await expect(annual).toContainText('−58 %')
    await expect(page.getByTestId('premium-price')).toContainText('4,17 €')
    await expect(page.getByTestId('premium-billing')).toHaveText(
      'Facturé 49,99 € par an au lieu de 119,88 €',
    )

    await page.getByRole('button', { name: 'Mensuel' }).click()
    await expect(page.getByRole('button', { name: 'Mensuel' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('premium-price')).toContainText('9,99 €')
    await expect(page.getByTestId('premium-billing')).toContainText('Facturé chaque mois')
  })

  test('un seul CTA par carte et dans le hero, Premium sur la surface sombre', async ({ page }) => {
    await page.goto('/tarifs')
    await prepareStablePage(page)

    const hero = page.locator('main > section').first()
    await expect(hero.getByRole('link')).toHaveCount(1)
    await expect(hero.getByRole('link', { name: /Google Play/ })).toHaveCount(0)

    await expect(page.getByTestId('plan-free').getByRole('link')).toHaveCount(1)
    const premium = page.getByTestId('plan-premium')
    await expect(premium.getByRole('link')).toHaveCount(1)
    await expect(premium.getByRole('link')).toHaveText('Commencer l’essai gratuit')
    // Obsidienne (#1e232c) en mode clair : la seule carte sombre de la page.
    await expect(premium).toHaveCSS('background-color', 'rgb(30, 35, 44)')
    await expect(premium.getByRole('link')).toHaveCSS('background-color', 'rgb(216, 178, 110)')

    await expect(page.getByText(/Le plus choisi/i)).toHaveCount(0)
  })

  test('rassurance factuelle et essai formulé comme le serveur l’applique', async ({ page }) => {
    await page.goto('/tarifs')
    await prepareStablePage(page)

    const reassurance = page.getByTestId('pricing-reassurance')
    await expect(reassurance).toContainText('Paiement par Stripe ou Google Play')
    await expect(reassurance).toContainText('Résiliation en ligne')
    await expect(reassurance).toContainText('Export de vos données')
    await expect(page.getByTestId('plan-premium')).toContainText('Essai gratuit de 7 jours')
    await expect(page.getByText(/selon offre/i)).toHaveCount(0)

    // Tableau détaillé conservé, une seule fois.
    await expect(page.getByRole('heading', { level: 2, name: 'Tableau Gratuit vs Premium' })).toBeVisible()
    await expect(page.getByText('Historique des séances')).toHaveCount(1)
  })

  test('cartes de prix (capture)', async ({ page }) => {
    await page.goto('/tarifs')
    await prepareStablePage(page)
    await expect(page.locator('section[aria-label="Offres et prix"]')).toHaveScreenshot('pricing-plans.png')
  })
})
