import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { clickCoachHeaderLink, expectCoachHeaderLinkVisible } from '../helpers/marketing-nav'
import { prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach cockpit entry', () => {
  test('header Coach link (anonymous) opens login with coach return path', async ({
    page,
  }) => {
    await page.goto('/')
    await prepareStablePage(page)

    await expectCoachHeaderLinkVisible(page)
    await clickCoachHeaderLink(page)

    await expect(page).toHaveURL(/\/auth\/login/)
    await expect(page.url()).toContain('returnTo=%2Fcoach')
  })

  test('anonymous coach page CTA opens login with return path', async ({ page }) => {
    await page.goto('/pour-les-coachs')
    await prepareStablePage(page)

    await page.getByRole('link', { name: /Accéder au cockpit/i }).click()
    await expect(page).toHaveURL(/\/auth\/login/)
    await expect(page.url()).toContain('returnTo=%2Fcoach')
  })

  test('login via header Coach lands on coach dashboard', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await page.goto('/')
    await prepareStablePage(page)

    await clickCoachHeaderLink(page)

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/coach(\/|$)/, { timeout: 45_000 })
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    )
  })
})