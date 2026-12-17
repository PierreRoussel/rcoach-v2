import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'

/**
 * Routes découpées (autoCodeSplitting) : la navigation côté client charge le
 * chunk de chaque route à la demande, sans erreur ni page blanche.
 */
function collectErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => {
    // ERR_ABORTED : requête annulée par une navigation (police en cours, etc.), sans gravité.
    const failure = request.failure()?.errorText ?? 'failed'
    if (/\/(assets|src)\//.test(request.url()) && !failure.includes('ERR_ABORTED')) {
      errors.push(`${failure} ${request.url()}`)
    }
  })
  return errors
}

const account = readLocalTestAccount()

test.describe('navigation entre routes découpées', () => {
  test('pages publiques : accueil → blog → article → retour au blog', async ({ page }) => {
    const errors = collectErrors(page)

    await page.goto('/')
    await expect(page.locator('h1').first()).toBeVisible()

    await page.goto('/blog')
    await expect(page.locator('h1').first()).toBeVisible()

    const article = page.locator('a[href^="/blog/"]').first()
    await article.click()
    await expect(page).toHaveURL(/\/blog\/[^/]+/)
    await expect(page.locator('article h1, h1').first()).toBeVisible()

    await page.getByRole('link', { name: /Retour au blog/ }).click()
    await expect(page).toHaveURL(/\/blog\/?$/)
    await expect(page.locator('h1').first()).toBeVisible()

    expect(errors).toEqual([])
  })

  test('espace athlète : Home → Séances → Diète → Social → Home', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md — skip auth')
    const errors = collectErrors(page)

    await loginWithLocalAccount(page, account!)
    const nav = page.getByRole('navigation', { name: 'Navigation principale' })

    for (const [label, url] of [
      ['Séances', /\/app\/sessions/],
      ['Diète', /\/app\/diet/],
      ['Social', /\/app\/friends/],
      ['Home', /\/app\/?$/],
    ] as const) {
      await nav.getByRole('link', { name: label }).click()
      await expect(page).toHaveURL(url)
      await expect(nav.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
      await expect(page.locator('main')).not.toBeEmpty()
    }

    expect(errors).toEqual([])
  })
})
