import { expect, test } from '@playwright/test'

import { NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

/**
 * URL inconnue : page 404 à l'adresse demandée (plus de redirection vers l'accueil,
 * qui produisait un soft 404 indexé). En production le statut 404 vient de
 * `dist/404.html` ; ici on vérifie le rendu de l'app que le prérendu fige.
 */
test.describe('page introuvable', () => {
  // Catalogue d'exercices vide : la fiche demandée n'existe pas, sans dépendre du backend.
  test.beforeEach(async ({ page }) => {
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      if (!route.request().postData()?.includes('list_public_exercises')) {
        await route.fallback()
        return
      }
      await route.fulfill({
        json: { data: { list_public_exercises: { value: { total: 0, limit: 1000, offset: 0, exercises: [] } } } },
      })
    })
  })

  for (const path of [
    '/page-qui-nexiste-pas',
    '/blog/article-inexistant',
    '/exercices/pectoraux/inexistant',
    '/exercices/groupe-inexistant',
  ]) {
    test(`${path} affiche la 404 sans rediriger`, async ({ page }) => {
      await page.goto(path)
      await prepareStablePage(page)

      await expect(page.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeVisible()
      expect(new URL(page.url()).pathname).toBe(path)
      await expect(page.locator('head meta[name="robots"]').last()).toHaveAttribute('content', /noindex/)
      // Une seule en-tête de site, même quand la 404 vient d'une route du site public.
      await expect(page.getByRole('banner')).toHaveCount(1)
    })
  }

  test('propose les pages principales', async ({ page }) => {
    await page.goto('/page-qui-nexiste-pas')
    await prepareStablePage(page)

    await page.getByRole('link', { name: /Calculateurs gratuits/ }).click()
    await expect(page).toHaveURL(/\/outils$/)
  })
})

test.describe('accueil — contenu jamais masqué', () => {
  test('les sections sous le pli restent lisibles avant leur animation', async ({ page }) => {
    await page.goto('/')
    await prepareStablePage(page)

    const comparison = page.getByText('Ce que RCoach fait, et les cas où une app plus simple vous suffit.')
    await expect(comparison).toBeAttached()
    const opacity = await comparison.evaluate((element) => {
      let node: Element | null = element
      let value = 1
      while (node) {
        value *= Number(getComputedStyle(node).opacity)
        node = node.parentElement
      }
      return value
    })
    expect(opacity).toBeGreaterThanOrEqual(0.8)
    await expect(page.getByText('Pas de classement inventé')).toHaveCount(0)
    await expect(page.getByText('Where can I download RCoach?')).toHaveCount(0)
  })
})
