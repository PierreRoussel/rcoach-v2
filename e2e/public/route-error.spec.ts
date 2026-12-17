import { expect, test } from '@playwright/test'

/**
 * Écran d'erreur générique du routeur (defaultErrorComponent) : en français, avec
 * « Réessayer » et « Retour à l'accueil ». Déclenché par un paramètre d'URL invalide
 * (validateSearch de /auth/verify refuse `flow=inconnu`).
 */
test.describe('écran d’erreur du routeur', () => {
  test('affiche un message FR et permet de revenir à l’accueil', async ({ page }) => {
    await page.goto('/auth/verify?flow=inconnu')

    const fallback = page.getByTestId('route-error')
    await expect(fallback).toBeVisible({ timeout: 15_000 })
    await expect(
      fallback.getByRole('heading', { name: 'Un problème est survenu' }),
    ).toBeVisible()
    await expect(page.getByText('Something went wrong')).toHaveCount(0)
    await expect(fallback.getByRole('button', { name: 'Réessayer' })).toBeVisible()

    const home = fallback.getByRole('link', { name: /Retour à l.accueil/ })
    await expect(home).toHaveAttribute('href', '/')
  })
})
