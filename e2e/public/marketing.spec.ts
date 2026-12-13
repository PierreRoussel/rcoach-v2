import { test, expect } from '@playwright/test'

import { expectCoachHeaderLinkVisible } from '../helpers/marketing-nav'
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

    await expectCoachHeaderLinkVisible(page)

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await expect(
      page.getByRole('heading', { name: /macros, poids et séances/i }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: /tracker « simple et gratuit »/i }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: /noter ses macros gratuitement/i }),
    ).toBeVisible()

    await expect(page).toHaveScreenshot('marketing-home.png', {
      fullPage: true,
    })
  })

  test('serves llms.txt for answer engines', async ({ request }) => {
    const response = await request.get('/llms.txt')
    expect(response.ok()).toBeTruthy()
    const body = await response.text()
    expect(body).toContain('com.rcoach.app')
    expect(body.toLowerCase()).toMatch(/macro/)
    expect(body).toContain('https://play.google.com/store/apps/details?id=com.rcoach.app')
  })

  test('hero demo validates set then shows recap without history CTA', async ({ page }) => {
    await page.goto('/')

    await page.getByTestId('demo-validate-set').first().click()
    await expect(page.getByTestId('demo-validate-set').first()).toContainText('Série validée')

    await page.getByTestId('demo-finish-session').first().click()
    const recap = page.getByTestId('demo-recap').first()
    await expect(recap).toBeVisible()
    await expect(recap).toContainText('nouveaux records')
    await expect(recap.getByRole('button', { name: /historique/i })).toHaveCount(0)

    await page.locator('#demo').scrollIntoViewIfNeeded()
    await expect(page.locator('#demo img[src="/marketing/phone-home.png"]')).toBeVisible()
    await expect(page.locator('#demo img[src="/marketing/phone-stats.png"]')).toBeVisible()
  })
})
