import { test, expect } from '@playwright/test'

/**
 * La silhouette musculaire est chargée à la demande (chunk séparé) :
 * elle doit s'afficher, recevoir les intensités et rester cliquable.
 */
test.describe('carte musculaire chargée à la demande', () => {
  test('la silhouette apparaît et la sélection d’un muscle la colore', async ({ page }) => {
    await page.route('**/*graphql*/v1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { list_public_exercises: { value: [] } } }),
      })
    })

    await page.goto('/exercices')

    const body = page.getByRole('img', { name: 'Carte musculaire face et dos' })
    await expect(body).toBeVisible()
    await expect(page.getByTestId('human-body-svg-placeholder')).toHaveCount(0)

    const interactive = body.locator('.muscle.human-body-muscle--interactive')
    await expect(interactive.first()).toBeAttached()
    await expect(body.locator('.muscle[data-intensity]')).toHaveCount(0)

    await interactive.first().dispatchEvent('click')

    await expect(body.locator('.muscle[data-intensity]').first()).toBeAttached()
  })
})
