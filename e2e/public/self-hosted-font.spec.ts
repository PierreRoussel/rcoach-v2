import { test, expect } from '@playwright/test'

/**
 * La police Hanken Grotesk est servie par l'application (hors ligne, shell
 * Android) : aucune requête vers Google Fonts, la police est chargée.
 */
test('police Hanken Grotesk auto-hébergée', async ({ page }) => {
  const externalFontRequests: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
      externalFontRequests.push(url)
    }
  })

  await page.goto('/login')
  await expect(page.locator('body')).toBeVisible()

  const loaded = await page.evaluate(async () => {
    await document.fonts.load('600 16px "Hanken Grotesk"', 'Séance')
    await document.fonts.ready
    return [...document.fonts].some(
      (face) => face.family.replace(/["']/g, '') === 'Hanken Grotesk' && face.status === 'loaded',
    )
  })

  expect(loaded).toBe(true)
  expect(externalFontRequests).toEqual([])
})
