import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('coach program builder', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip e2e coach')

  test('wizard accessible from programmes list', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { name: 'Nouveau programme' })).toBeVisible()
    await expect(page.getByLabel('Nom')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Publier le programme' })).toBeVisible()

    await expect(page).toHaveScreenshot('coach-program-wizard.png', {
      fullPage: true,
    })
  })
})