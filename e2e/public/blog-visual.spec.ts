import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

test.describe('blog SEO visuel', () => {
  test('index avec couvertures et cartes', async ({ page }) => {
    await page.goto('/blog')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const cover = page.locator('article img[src^="/blog/covers/"]').first()
    await expect(cover).toBeVisible()

    await expect(page).toHaveScreenshot('blog-index.png', { fullPage: true })
  })

  test('article avec sommaire et figure produit', async ({ page }) => {
    await page.goto('/blog/comment-suivre-ses-macros')
    await prepareStablePage(page)

    await expect(page.getByRole('navigation', { name: /Sommaire/i })).toBeVisible()
    await expect(page.locator('img[src="/marketing/phone-diet-light.png"]')).toBeVisible()
    await expect(page.locator('meta[property="og:image"][content*="blog/covers"]')).toHaveAttribute(
      'content',
      /comment-suivre-ses-macros\.webp/,
    )
  })
})