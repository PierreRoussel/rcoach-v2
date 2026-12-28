import { expect, test } from '@playwright/test'

/**
 * Pages publiques sur téléphone : pas de défilement horizontal, y compris avant
 * l'apparition des sections au défilement (animations actives, contrairement au
 * réglage par défaut de la suite).
 */
test.use({ isMobile: true, hasTouch: true })

for (const width of [360, 390]) {
  for (const path of ['/', '/tarifs', '/pour-les-coachs']) {
    test(`${path} ne déborde pas en largeur à ${width} px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.setViewportSize({ width, height: 844 })
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

      const scrollWidth = () => page.evaluate(() => document.documentElement.scrollWidth)
      expect(await scrollWidth()).toBe(width)

      // Sections apparues : toujours à la largeur de l'écran.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await expect(page.locator('footer')).toBeInViewport()
      expect(await scrollWidth()).toBe(width)
    })
  }
}

test('la police du texte est préchargée et a des polices de secours calées', async ({ page }) => {
  await page.goto('/tarifs')
  const preload = page.locator('head link[rel="preload"][as="font"]')
  await expect(preload).toHaveCount(1)
  await expect(preload).toHaveAttribute('href', /hanken-grotesk-latin-wght-normal.*\.woff2$/)
  const family = await page
    .getByRole('heading', { level: 1 })
    .evaluate((element) => getComputedStyle(element).fontFamily)
  expect(family).toContain('Hanken Secours Arial')
})
