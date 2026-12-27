import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * Paiement Coach Pro. Session, GraphQL et functions entièrement simulés : aucun compte,
 * aucun appel Stripe. Nécessite `VITE_COACH_PRO_CHECKOUT=true` sur le serveur de dev.
 */
test.skip(process.env.VITE_COACH_PRO_CHECKOUT !== 'true', 'Paiement Coach Pro désactivé')

const USER_ID = '00000000-0000-4000-8000-000000000001'
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
}

async function openAsCoach(page: Page, subscription: unknown, functionBody: unknown) {
  const functionCalls: Array<{ url: string; body: unknown }> = []
  const exp = Math.floor(Date.now() / 1000) + 3600
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const accessToken = `${part({ alg: 'none' })}.${part({
    sub: USER_ID,
    exp,
    'https://hasura.io/jwt/claims': { 'x-hasura-user-id': USER_ID, 'x-hasura-default-role': 'user' },
  })}.sig`
  const session = {
    accessToken,
    accessTokenExpiresIn: 3600,
    refreshToken: 'refresh',
    refreshTokenId: 'refresh-id',
    user: { id: USER_ID, email: 'coach@example.test', displayName: 'Coach', roles: ['user'] },
  }
  await page.addInitScript(
    (value) => localStorage.setItem('nhostSession', value),
    JSON.stringify(session),
  )

  await page.route(/nhost\.run/, async (route: Route) => {
    const request = route.request()
    const reply = (body: unknown) =>
      route.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(body) })
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (request.url().includes('.functions.')) {
      functionCalls.push({ url: request.url(), body: request.postDataJSON() })
      return reply(functionBody)
    }
    if (request.url().includes('.auth.')) return reply(session)
    const query = request.postData() ?? ''
    if (query.includes('GetMyCoachSubscription')) {
      return reply({ data: { coach_subscriptions_by_pk: subscription } })
    }
    if (query.includes('GetMyProfile')) {
      return reply({ data: { profiles: [{ id: USER_ID, user_id: USER_ID, role: 'both' }] } })
    }
    return reply({ data: {} })
  })
  await page.route('https://checkout.stripe.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Stripe</h1>' }),
  )
  await page.goto('/pour-les-coachs#tarifs')
  return functionCalls
}

test('un coach paie Pro au mois', async ({ page }) => {
  const calls = await openAsCoach(page, null, { checkoutUrl: 'https://checkout.stripe.com/test' })
  await page.getByRole('radio', { name: 'Mensuel' }).click()
  await page.getByTestId('coach-plan-pro').getByRole('button', { name: /Passer Pro/ }).click()

  await expect(page).toHaveURL('https://checkout.stripe.com/test')
  expect(calls).toHaveLength(1)
  expect(calls[0]!.url).toContain('/stripe-checkout')
  expect(calls[0]!.body).toMatchObject({ billingPeriod: 'monthly', product: 'coach_pro' })
})

test('un coach abonné gère son abonnement au lieu de payer deux fois', async ({ page }) => {
  await openAsCoach(
    page,
    { status: 'active', billing_period: 'monthly', current_period_end: null },
    { portalUrl: 'https://checkout.stripe.com/portal' },
  )
  const card = page.getByTestId('coach-plan-pro')
  await expect(card.getByRole('button', { name: 'Gérer mon abonnement Pro' })).toBeVisible()
  await expect(card.getByRole('button', { name: /Passer Pro/ })).toHaveCount(0)
  await card.screenshot({ path: 'test-results/coach-pro-abonne.png' })
})

test('un paiement indisponible affiche une erreur lisible', async ({ page }) => {
  await openAsCoach(page, null, {})
  const card = page.getByTestId('coach-plan-pro')
  await card.getByRole('button', { name: /Passer Pro/ }).click()
  await expect(card.getByRole('alert')).toBeVisible()
  await card.screenshot({ path: 'test-results/coach-pro-erreur.png' })
})
