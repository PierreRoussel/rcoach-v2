import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

test.describe('marketing landing', () => {
  test('home visual', async ({ page }) => {
    await page.goto('/')
    await prepareStablePage(page)

    const playLink = page.getByRole('link', { name: /Google Play/i }).first()
    await expect(playLink).toBeVisible()
    await expect(playLink).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=com.rcoach.app',
    )

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await expect(page).toHaveScreenshot('marketing-home.png', {
      fullPage: true,
    })
  })

  test('interactive demos respond to taps', async ({ page }) => {
    await page.goto('/')

    await page.getByTestId('demo-validate-set').first().click()
    await expect(page.getByTestId('demo-set-2').first()).toBeVisible()

    await page.getByTestId('demo-finish-session').first().click()
    await expect(page.getByTestId('demo-recap').first()).toBeVisible()
    await expect(page.getByTestId('demo-recap').first()).toContainText('nouveaux records')

    await page.locator('#demo').scrollIntoViewIfNeeded()
    await page.getByRole('button', { name: 'Pectoraux' }).click()
    await expect(page.getByTestId('demo-body-active')).toContainText('Pectoraux')

    await page.getByRole('button', { name: /Semaine S6/i }).click()
    await expect(page.getByTestId('demo-chart-pr')).toBeVisible()
  })
})
