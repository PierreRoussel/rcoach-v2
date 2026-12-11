import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

test.describe('auth register', () => {
  test('register visual', async ({ page }) => {
    await page.goto('/auth/register')
    await prepareStablePage(page)
    await expect(page.getByRole('button', { name: 'Créer mon compte' })).toBeVisible()
    await expect(page).toHaveScreenshot('auth-register.png', {
      fullPage: true,
    })
  })
})
