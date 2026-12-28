import { expect, test } from '@playwright/test'

test('le calculateur dit si un rack passe sous le plafond', async ({ page }) => {
  await page.goto('/materiel/index.html')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('sous votre plafond')
  const row = page.locator('tr[data-id="atx-prx-510"] .v')
  await expect(row).toHaveText('Rentre, tractions possibles')
  await page.getByLabel(/Plafond, au point/).fill('215')
  await expect(row).toHaveText('Rentre, sans tractions')
  await page.getByLabel(/Plafond, au point/).fill('190')
  await expect(row).toHaveText('Trop haut')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
