import { expect, test } from '@playwright/test'

import { expectNoAxeViolations } from '../helpers/axe'

test('le calculateur donne le palier suivant de chaque haltère réglable', async ({ page }) => {
  await page.goto('/materiel/halteres-reglables.html')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('haltères réglables')

  const nuobell = page.locator('tr[data-id="nuobell-232"] .v')
  await expect(nuobell).toHaveText('10 → 12 kg, +20 %. Grand saut : 16 répétitions')
  await page.getByLabel(/Votre charge actuelle/).fill('20')
  await expect(nuobell).toHaveText('20 → 22 kg, +10 %. Passe dès 12 répétitions')
  await expect(page.locator('tr[data-id="decathlon-kit-20"] .v')).toHaveText('Trop léger : s’arrête à 10 kg')
  await page.getByLabel(/Votre charge actuelle/).fill('12,5')
  await expect(page.locator('tr[data-id="powerblock-elite-exp-32"] .v')).toContainText('12,5 → 13,6 kg')

  const bouton = page.getByRole('button', { name: 'NÜOBELL 232' })
  expect((await bouton.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await bouton.click()
  await expect(bouton).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#leg')).toContainText('NÜOBELL 232')
  await expect(page.locator('#echelle li')).toHaveCount(15)

  await page.getByLabel(/Votre charge actuelle/).fill('0')
  await expect(page.getByRole('status')).toHaveText('Entrez une charge entre 1 et 60 kg.')
  await expect(nuobell).toHaveText('')

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expectNoAxeViolations(page)
})

test('la page haltères se lit sans JavaScript et mène à la page rack', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL })
  const page = await context.newPage()
  await page.goto('/materiel/halteres-reglables.html')
  await expect(page.locator('#echelle li')).toHaveCount(14)
  await expect(page.locator('tr[data-id="nuobell-232"]')).toContainText('9 sur 15')
  await expect(page.getByRole('link', { name: 'Rack et plafond' })).toHaveAttribute('href', '/materiel/')
  await context.close()
})
