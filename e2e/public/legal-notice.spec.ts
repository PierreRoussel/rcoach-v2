import { expect, test } from '@playwright/test'

test.describe('mentions légales', () => {
  test('identifient les hébergeurs', async ({ page }) => {
    await page.goto('/legal/mentions-legales')
    await expect(page.getByRole('heading', { name: 'Hébergeurs' })).toBeVisible()
    await expect(page.getByText(/Cloudflare, Inc\. — .*101 Townsend St, San Francisco/)).toBeVisible()
    await expect(page.getByText(/^Nhost AB — base de données.*Segeltorp, Suède/)).toBeVisible()
  })
})
