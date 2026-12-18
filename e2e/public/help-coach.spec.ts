import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

async function jsonLdTypes(page: Page): Promise<string[]> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents()
  return blocks.flatMap((text) => {
    const data = JSON.parse(text) as Record<string, unknown> | Array<Record<string, unknown>>
    return (Array.isArray(data) ? data : [data]).map((item) => String(item['@type']))
  })
}

test.describe('centre d’aide coach (public)', () => {
  test('/help mène au sommaire de l’aide coach', async ({ page }) => {
    await page.goto('/help')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: 'Aide & support' })).toBeVisible()
    await page.getByTestId('help-coach-entry').click()

    await expect(page).toHaveURL(/\/help\/coach$/)
    await expect(page.getByTestId('help-coach-index')).toBeVisible()
  })

  test('sommaire : rubriques, 13 guides, un seul H1', async ({ page }) => {
    await page.goto('/help/coach')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 2, name: 'Bien démarrer' })).toBeVisible()
    await expect(page.locator('a[href^="/help/coach/"]')).toHaveCount(13)
    await expect(page.locator('link[rel="canonical"]').last()).toHaveAttribute('href', /\/help\/coach$/)
    expect(await jsonLdTypes(page)).toEqual(expect.arrayContaining(['BreadcrumbList', 'ItemList']))

    await expect(page).toHaveScreenshot('help-coach-index.png', { fullPage: true })
  })

  test('page d’aide : fil d’Ariane, FAQ, JSON-LD et navigation', async ({ page }) => {
    await page.goto('/help/coach')
    await page.getByRole('link', { name: /Inviter un client sur RCoach/ }).click()
    await expect(page).toHaveURL(/\/help\/coach\/inviter-clients$/)
    await prepareStablePage(page)

    const article = page.getByTestId('help-article')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('navigation', { name: 'Fil d’Ariane' })).toContainText('Espace coach')
    await expect(page.getByRole('navigation', { name: /Sommaire/i })).toBeVisible()
    await expect(article.getByRole('heading', { level: 2, name: 'Questions fréquentes' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Ouvrir : / }).first()).toHaveAttribute('href', /^\/(coach|app)/)
    expect(await jsonLdTypes(page)).toEqual(expect.arrayContaining(['BreadcrumbList', 'FAQPage']))

    await page.getByRole('navigation', { name: 'Fil d’Ariane' }).getByRole('link', { name: 'Espace coach' }).click()
    await expect(page).toHaveURL(/\/help\/coach$/)
  })

  test('guide du maintien calorique : conditions, fiabilité et lien depuis la fiche client', async ({ page }) => {
    await page.goto('/help/coach/fiche-client')
    await prepareStablePage(page)
    await page.getByTestId('help-article').getByRole('link', { name: 'Maintien calorique estimé' }).click()
    await expect(page).toHaveURL(/\/help\/coach\/maintien-calorique$/)

    const article = page.getByTestId('help-article')
    await expect(page.getByRole('heading', { level: 1, name: /Maintien calorique estimé/ })).toBeVisible()
    for (const name of ['Les conditions pour afficher une estimation', 'Ce que RCoach écarte', 'La fiabilité']) {
      await expect(article.getByRole('heading', { level: 2, name })).toBeVisible()
    }
    await expect(article).toContainText('42 derniers jours')
    expect(await jsonLdTypes(page)).toEqual(expect.arrayContaining(['BreadcrumbList', 'FAQPage']))
  })

  test('les guides décrivent Qui a besoin de vous, le bilan de la semaine et la rétention', async ({ page }) => {
    const cases = [
      { slug: 'tableau-de-bord', heading: 'Qui a besoin de vous', text: 'Prioritaire' },
      { slug: 'fiche-client', heading: 'Le bilan de la semaine', text: 'Copier le bilan' },
      { slug: 'statistiques', heading: 'Rétention', text: 'Rétention à 90 jours' },
    ]
    for (const { slug, heading, text } of cases) {
      await page.goto(`/help/coach/${slug}`)
      const article = page.getByTestId('help-article')
      await expect(article.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      await expect(article).toContainText(text)
    }
  })

  test('slug inconnu : pas de page d’aide fantôme', async ({ page }) => {
    await page.goto('/help/coach/page-inexistante')
    await expect(page.getByTestId('help-article')).toHaveCount(0)
  })
})

test.describe('centre d’aide coach depuis l’espace coach', () => {
  test('la navigation coach et le « ? » du tableau de bord mènent à l’aide', async ({ page, isMobile }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.goto('/coach')
    await dismissAccountDialogs(page)
    await expect(page.getByRole('heading', { name: 'Tableau de bord', exact: true })).toBeVisible({ timeout: 45_000 })

    await expect(page.getByRole('link', { name: 'Aide : lire le tableau de bord' })).toHaveAttribute(
      'href',
      '/help/coach/tableau-de-bord',
    )

    if (isMobile) {
      // Sur mobile, l'aide est dans le menu du compte (une seule entrée « Aide »).
      await page.getByRole('button', { name: 'Menu du compte' }).click()
      await page.getByRole('dialog', { name: 'Mon compte' }).getByTestId('coach-menu-help').click()
    } else {
      await page.getByTestId('coach-sidebar-help').click()
    }
    await expect(page).toHaveURL(/\/help\/coach$/)
    await expect(page.getByTestId('help-coach-index')).toBeVisible()
  })
})
