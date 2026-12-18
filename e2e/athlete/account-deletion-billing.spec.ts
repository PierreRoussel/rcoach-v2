import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'

const account = readLocalTestAccount()

/** Simule le fournisseur d'abonnement et bloque toute suppression réelle. */
async function mockSubscriptionProvider(page: Page, provider: 'play' | 'stripe') {
  await page.route(/account-delete/, (route) => route.abort())
  await page.route(/\/v1(\/graphql)?$/, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('DeleteMyAccount')) {
      await route.abort()
      return
    }
    if (body.includes('GetMySubscription') || body.includes('reconcile_my_subscription')) {
      const response = await route.fetch()
      const json = await response.json()
      const rows = [
        ...(json?.data?.subscriptions ?? []),
        ...(json?.data?.reconcile_my_subscription ?? []),
      ]
      for (const row of rows) {
        row.provider = provider
        row.status = 'active'
        row.tier = 'premium'
      }
      await route.fulfill({ json })
      return
    }
    await route.continue()
  })
}

test.describe('suppression de compte : avertissement abonnement', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test('abonnement Google Play : demande de résilier dans le Play Store avant de confirmer', async ({ page }) => {
    await mockSubscriptionProvider(page, 'play')
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/profile/settings')
    await dismissAccountDialogs(page)

    await page.getByRole('button', { name: 'Supprimer mon compte' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog.getByText('Résiliez d’abord votre abonnement Google Play')).toBeVisible()
    await expect(
      dialog.getByRole('link', { name: 'Gérer mes abonnements Google Play' }),
    ).toHaveAttribute('href', 'https://play.google.com/store/account/subscriptions')

    await dialog.getByRole('button', { name: 'Annuler' }).click()
    await expect(dialog).toBeHidden()
  })

  test('abonnement Stripe : annonce la résiliation automatique', async ({ page }) => {
    await mockSubscriptionProvider(page, 'stripe')
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/profile/settings')
    await dismissAccountDialogs(page)

    await page.getByRole('button', { name: 'Supprimer mon compte' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog.getByText(/sera résilié automatiquement/)).toBeVisible()
    // Action irréversible : bouton de confirmation au style destructif.
    await expect(dialog.getByRole('button', { name: 'Confirmer la suppression' })).toHaveClass(/bg-destructive/)
    await dialog.getByRole('button', { name: 'Annuler' }).click()
  })
})
