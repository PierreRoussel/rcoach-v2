import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { blockGraphqlMutations } from '../helpers/graphql-guard'
import { dismissAccountDialogs } from '../helpers/stable'

const account = readLocalTestAccount()

const GRAVATAR_URL = 'https://www.gravatar.com/avatar/e2e0000000000000000000000000000?s=200&d=identicon'
const GOOGLE_URL = 'https://lh3.googleusercontent.com/a/e2e-avatar=s96-c'

/** PNG 1×1 transparent. */
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

function replaceAvatarUrls(value: unknown, avatarUrl: string): unknown {
  if (Array.isArray(value)) return value.map((item) => replaceAvatarUrls(item, avatarUrl))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        key === 'avatar_url' || key === 'avatarUrl'
          ? avatarUrl
          : replaceAvatarUrls(entry, avatarUrl),
      ]),
    )
  }
  return value
}

/**
 * Simule un `avatar_url` donné sur les réponses GraphQL (lecture seule) et sert les images :
 * Gravatar répond 404 quand `d=404` est demandé (compte sans vrai Gravatar), Google sert un PNG.
 */
async function simulateAvatar(page: Page, avatarUrl: string): Promise<string[]> {
  await blockGraphqlMutations(page)
  await page.route(/\/v1(\/graphql)?$/, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    // Les mutations retombent sur le garde (aucune écriture réelle).
    if (route.request().method() !== 'POST' || /^\s*mutation\b/.test(query)) {
      await route.fallback()
      return
    }
    const response = await route.fetch()
    const body = (await response.json()) as unknown
    await route.fulfill({ response, json: replaceAvatarUrls(body, avatarUrl) })
  })

  const imageRequests: string[] = []
  await page.route(/^https:\/\/([a-z0-9-]+\.)*gravatar\.com\//, async (route) => {
    const url = new URL(route.request().url())
    imageRequests.push(url.toString())
    if (url.searchParams.get('d') === '404') {
      await route.fulfill({ status: 404, body: 'Not Found' })
      return
    }
    await route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1PX })
  })
  await page.route(/^https:\/\/lh3\.googleusercontent\.com\//, async (route) => {
    imageRequests.push(route.request().url())
    await route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1PX })
  })
  return imageRequests
}

test.describe('avatar : Gravatar par défaut → initiales', () => {
  test.skip(!account, 'Pas de compte dans .local/test-account.md')

  // Requêtes encore en vol à la fin du test : leur réponse est libérée avec la page.
  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  })

  test('un Gravatar absent (404) laisse voir les initiales', async ({ page }) => {
    const imageRequests = await simulateAvatar(page, GRAVATAR_URL)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)

    const avatar = page.getByTestId('profile-avatar-link')
    await expect(avatar).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(() => imageRequests.some((url) => url.includes('gravatar.com')), { timeout: 15_000 })
      .toBe(true)

    const gravatarRequest = new URL(imageRequests.find((url) => url.includes('gravatar.com'))!)
    expect(gravatarRequest.searchParams.get('d')).toBe('404')
    expect(gravatarRequest.searchParams.get('s')).toBe('200')

    await expect(avatar.locator('[data-slot="avatar-fallback"]')).toBeVisible()
    await expect(avatar.locator('[data-slot="avatar-image"]')).toHaveCount(0)
  })

  test('un avatar Google est affiché sans modification de son URL', async ({ page }) => {
    await simulateAvatar(page, GOOGLE_URL)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)

    const avatar = page.getByTestId('profile-avatar-link')
    const image = avatar.locator('[data-slot="avatar-image"]')
    await expect(image).toBeVisible({ timeout: 30_000 })
    await expect(image).toHaveAttribute('src', GOOGLE_URL)
    await expect(avatar.locator('[data-slot="avatar-fallback"]')).toHaveCount(0)
  })
})
