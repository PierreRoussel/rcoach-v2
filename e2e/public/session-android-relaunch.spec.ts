import { expect, test, type Page } from '@playwright/test'

/**
 * Relance de l'app Android, backend simulé. Chaque renouvellement change le refresh token et
 * révoque l'ancien. Le WebView écrit son localStorage sur disque en différé : si le système tue
 * l'app juste après, il revient avec l'ancien token alors que les Preferences ont le bon.
 */

const USER_ID = '11111111-1111-4111-8111-111111111111'
const SESSION_KEY = 'nhostSession'
/** Implémentation web de Capacitor Preferences : localStorage avec préfixe. */
const NATIVE_KEY = `CapacitorStorage.${SESSION_KEY}`

function buildSession(refreshToken: string, expiresInSeconds: number) {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const claims = {
    exp,
    iat: exp - 900,
    sub: USER_ID,
    'https://hasura.io/jwt/claims': { 'x-hasura-user-id': USER_ID },
  }
  return {
    accessToken: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}.signature`,
    accessTokenExpiresIn: 900,
    refreshToken,
    refreshTokenId: 'session-1',
    user: { id: USER_ID, displayName: 'Test', email: 'test@example.com' },
    decodedToken: { ...claims, exp: exp * 1000, iat: (exp - 900) * 1000 },
  }
}

async function mockBackend(page: Page, options: { validToken: string; authDown?: boolean }) {
  let validToken = options.validToken
  const usedTokens: string[] = []
  let refusals = 0
  await page.route(/\.nhost\.run\//, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'OPTIONS') return route.fallback()
    if (url.pathname.endsWith('/token')) {
      const { refreshToken } = request.postDataJSON() as { refreshToken: string }
      usedTokens.push(refreshToken)
      if (options.authDown) return route.fulfill({ status: 503, json: { error: 'unavailable' } })
      if (refreshToken !== validToken) {
        return route.fulfill({
          status: 401,
          json: { status: 401, error: 'invalid-refresh-token', message: 'Invalid refresh token' },
        })
      }
      validToken = `${refreshToken}+`
      const { decodedToken: _decoded, ...session } = buildSession(validToken, 900)
      return route.fulfill({ json: session })
    }
    if (url.hostname.includes('.graphql.')) {
      if (options.authDown) {
        refusals += 1
        return route.fulfill({
          json: {
            errors: [
              { message: 'Could not verify JWT: JWTExpired', extensions: { code: 'invalid-jwt' } },
            ],
          },
        })
      }
      const profile = { id: USER_ID, onboarding_completed_at: '2026-01-01T00:00:00Z' }
      return route.fulfill({ json: { data: { profiles_by_pk: profile, profiles: [profile] } } })
    }
    return route.fulfill({ json: {} })
  })
  return { usedTokens, graphqlRefusals: () => refusals }
}

async function seedStorage(page: Page, entries: Record<string, unknown>) {
  await page.addInitScript(
    (values) => {
      Object.assign(window, { CapacitorCustomPlatform: { name: 'android', plugins: {} } })
      if (sessionStorage.getItem('__seeded')) return
      sessionStorage.setItem('__seeded', '1')
      for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value)
    },
    Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, JSON.stringify(v)])),
  )
}

const storedToken = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null')?.refreshToken ?? null, key)

test.describe('relance de l’app Android', () => {
  test('localStorage en retard sur les Preferences → toujours connecté', async ({ page }) => {
    const backend = await mockBackend(page, { validToken: 'recent' })
    await seedStorage(page, {
      [SESSION_KEY]: buildSession('ancien', -7200),
      [NATIVE_KEY]: buildSession('recent', -3600),
    })

    await page.goto('/app')
    await expect.poll(() => storedToken(page, SESSION_KEY), { timeout: 30_000 }).toBe('recent+')
    await expect.poll(() => storedToken(page, NATIVE_KEY)).toBe('recent+')
    await expect(page).toHaveURL(/\/app(\/|$|\?)/)
    expect(backend.usedTokens).not.toContain('ancien')
  })

  test('service d’auth indisponible au lancement → pas renvoyé au login', async ({ page }) => {
    const backend = await mockBackend(page, { validToken: 'recent', authDown: true })
    const session = buildSession('recent', -3600)
    await seedStorage(page, { [SESSION_KEY]: session, [NATIVE_KEY]: session })
    const loginVisits: string[] = []
    page.on('framenavigated', (frame) => {
      if (frame.url().includes('/auth/login')) loginVisits.push(frame.url())
    })

    await page.goto('/app')
    // Le garde a reçu le refus du JWT, puis on lui laisse le temps de (ne pas) rediriger.
    await expect.poll(() => backend.graphqlRefusals(), { timeout: 30_000 }).toBeGreaterThan(1)
    await page.waitForTimeout(3_000)
    await expect(page).toHaveURL(/\/app(\/|$|\?)/)
    expect(loginVisits).toEqual([])
    expect(await storedToken(page, SESSION_KEY)).toBe('recent')
  })
})
