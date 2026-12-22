import { test, expect } from '@playwright/test'

test.describe('simulateur de parrainage (public)', () => {
  test('coach puis athlète : les gains se recalculent', async ({ page }) => {
    await page.goto('/parrainage')
    const sim = page.getByTestId('affiliate-simulator')
    await expect(sim).toBeVisible({ timeout: 30_000 })

    // Coach par défaut : 15 clients, 30 % Premium → 5 clients Premium
    await expect(page.getByTestId('coach-monthly')).toContainText('€')
    const before = await page.getByTestId('coach-monthly').textContent()
    const thumb = page.getByTestId('coach-clients').getByRole('slider')
    await thumb.focus()
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('coach-clients-value')).toHaveText('25')
    await expect(page.getByTestId('coach-monthly')).not.toHaveText(before ?? '')

    await page.getByRole('tab', { name: 'Je suis athlète' }).click()
    await expect(page.getByTestId('athlete-months')).toHaveText('3 mois')
    const friends = page.getByTestId('athlete-friends').getByRole('slider')
    await friends.focus()
    await page.keyboard.press('End')
    await expect(page.getByTestId('athlete-months')).toHaveText('12 mois')
  })
})
