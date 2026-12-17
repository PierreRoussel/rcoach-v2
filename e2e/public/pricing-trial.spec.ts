import { expect, test } from '@playwright/test'

test.describe('tarifs : durée d’essai unique (SPEC-STORE-007)', () => {
  test('annonce uniquement l’essai de 7 jours appliqué par le serveur', async ({ page }) => {
    await page.goto('/tarifs')
    await page.getByRole('button', { name: 'Y a-t-il un essai Premium ?' }).click()
    await expect(page.getByText('7 jours d’essai gratuit, sans carte bancaire')).toBeVisible()
    await expect(page.getByText(/14 jours d’essai/)).toHaveCount(0)
  })
})
