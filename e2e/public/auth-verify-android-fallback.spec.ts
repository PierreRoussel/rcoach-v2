import { expect, test } from '@playwright/test'

/**
 * Surface web du repli « Ouvrir dans RCoach » (signup Android → clic mail hors app).
 * Le deep link natif / Preferences PKCE se valide sur device ; ici on couvre l’UI PWA.
 */
test.describe('auth verify Android fallback', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })

  test('montre le CTA app quand la session PKCE est absente', async ({ page }) => {
    await page.goto('/auth/verify?code=fake-code-no-pkce&flow=signup')

    await expect(page.getByRole('heading', { name: 'Ouvrir RCoach' })).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByRole('link', { name: 'Ouvrir dans RCoach' })).toHaveAttribute(
      'href',
      /com\.rcoach\.app:\/\/auth\/verify\?code=fake-code-no-pkce/,
    )
    await expect(page).toHaveScreenshot('auth-verify-android-fallback.png')
  })
})
