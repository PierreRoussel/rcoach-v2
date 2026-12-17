import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { clickCoachHeaderLink, expectCoachHeaderLinkVisible } from '../helpers/marketing-nav'
import { prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach cockpit entry', () => {
  test('header Coach link (anonymous) opens the website coach landing, not login', async ({
    page,
  }) => {
    await page.goto('/')
    await prepareStablePage(page)

    await expectCoachHeaderLinkVisible(page)
    await clickCoachHeaderLink(page)

    await expect(page).toHaveURL(/\/pour-les-coachs$/)
    await expect(page.getByTestId('coach-conversion-landing')).toBeVisible({ timeout: 30_000 })
  })

  test('coach signed in: header Coach opens the dashboard', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })

    await page.goto('/')
    await prepareStablePage(page)
    await clickCoachHeaderLink(page)

    await page.waitForURL(/\/coach(\/|$)/, { timeout: 45_000 })
    await expect(page.getByRole('heading', { name: 'Tableau de bord', exact: true })).toBeVisible()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    )
  })
})
