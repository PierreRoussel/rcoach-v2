import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

async function jsonLdTypes(page: Page): Promise<string[]> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents()
  return blocks.flatMap((text) => {
    const data = JSON.parse(text) as Record<string, unknown> | Array<Record<string, unknown>>
    return (Array.isArray(data) ? data : [data]).map((item) => String(item['@type']))
  })
}

test.describe('centre d’aide athlète (public)', () => {
  test('/help liste les deux centres et mène à l’aide de l’application', async ({ page }) => {
    await page.goto('/help')
    await prepareStablePage(page)

    await expect(page.getByTestId('help-coach-entry')).toBeVisible()
    await page.getByTestId('help-athlete-entry').click()

    await expect(page).toHaveURL(/\/help\/athlete$/)
    await expect(page.getByTestId('help-athlete-index')).toBeVisible()
  })

  test('/help : liens lisibles (brand-accent) et carte contact sans contour', async ({ page }) => {
    await page.goto('/help')
    await prepareStablePage(page)

    const brandAccent = await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.className = 'text-brand-accent'
      document.body.append(probe)
      const color = getComputedStyle(probe).color
      probe.remove()
      return color
    })
    const mail = page.getByRole('link', { name: 'support@rcoach.fr' }).first()
    await expect(mail).toHaveCSS('color', brandAccent)
    await expect(page.getByRole('link', { name: 'Supprimer son compte et ses données' })).toHaveCSS(
      'color',
      brandAccent,
    )
    const card = page.getByRole('heading', { name: 'Nous contacter' }).locator('..')
    await expect(card).toHaveCSS('border-top-width', '0px')
  })

  test('sommaire : rubriques, 10 guides, un seul H1, canonical', async ({ page }) => {
    await page.goto('/help/athlete')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 2, name: 'Nutrition' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Entraînement' })).toBeVisible()
    await expect(page.locator('a[href^="/help/athlete/"]')).toHaveCount(10)
    await expect(page.locator('link[rel="canonical"]').last()).toHaveAttribute('href', /\/help\/athlete$/)
    expect(await jsonLdTypes(page)).toEqual(expect.arrayContaining(['BreadcrumbList', 'ItemList']))
  })

  test('page séance active : HowTo, FAQ, fil d’Ariane et page suivante', async ({ page }) => {
    await page.goto('/help/athlete')
    await page.getByRole('link', { name: /Réaliser une séance/ }).click()
    await expect(page).toHaveURL(/\/help\/athlete\/seance-active$/)
    await prepareStablePage(page)

    const article = page.getByTestId('help-article')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(article.getByRole('heading', { level: 2, name: 'Le calculateur de disques' })).toBeVisible()
    await expect(article.getByRole('heading', { level: 2, name: 'Questions fréquentes' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Fil d’Ariane' })).toContainText('Application')
    expect(await jsonLdTypes(page)).toEqual(
      expect.arrayContaining(['BreadcrumbList', 'HowTo', 'FAQPage']),
    )

    await page
      .getByRole('navigation', { name: 'Pages précédente et suivante' })
      .getByRole('link', { name: /Historique, records/ })
      .click()
    await expect(page).toHaveURL(/\/help\/athlete\/historique-records$/)

    await page.getByRole('navigation', { name: 'Fil d’Ariane' }).getByRole('link', { name: 'Application' }).click()
    await expect(page).toHaveURL(/\/help\/athlete$/)
  })

  test('slug inconnu : pas de page d’aide fantôme', async ({ page }) => {
    await page.goto('/help/athlete/page-inexistante')
    await expect(page.getByTestId('help-article')).toHaveCount(0)
  })
})

test.describe('centre d’aide athlète depuis l’application', () => {
  test.skip(!account, 'Pas de compte dans .local/test-account.md')

  test('le profil ouvre les guides de l’application hors de l’app', async ({ page, context }) => {
    await loginWithLocalAccount(page, account!)
    await page.waitForURL(/\/app\/?$/, { timeout: 45_000 })
    await dismissAccountDialogs(page)

    await page.goto('/app/profile')
    const link = page.getByTestId('profile-athlete-help-link')
    await expect(link).toBeVisible({ timeout: 45_000 })
    await expect(link).toHaveAttribute('href', /\/help\/athlete\?from=app$/)
    await expect(link).toHaveAttribute('target', '_blank')

    const [helpPage] = await Promise.all([context.waitForEvent('page'), link.click()])
    await helpPage.waitForLoadState()
    await expect(helpPage.getByTestId('help-athlete-index')).toBeVisible()
  })
})
