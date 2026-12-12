import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

test.describe('marketing landing', () => {
  test('home visual', async ({ page }) => {
    await page.goto('/')
    await prepareStablePage(page)

    const playLink = page.getByRole('link', { name: /Google Play/i }).first()
    await expect(playLink).toBeVisible()
    await expect(playLink).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=com.rcoach.app',
    )

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await expect(page).toHaveScreenshot('marketing-home.png', {
      fullPage: true,
    })
  })
})
