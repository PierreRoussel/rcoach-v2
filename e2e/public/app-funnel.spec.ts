import { expect, test } from '@playwright/test'

/** La fonction `funnel-event` est interceptée : aucun compteur réel n'est incrémenté. */
test('arrivée : l’ouverture puis la tentative de connexion sont comptées une fois', async ({ page }) => {
  const events: unknown[] = []
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }
  await page.addInitScript(() => Object.assign(window, { __rcoachFunnelTest: true }))
  await page.route('**/funnel-event', async (route) => {
    if (route.request().method() === 'POST') events.push(route.request().postDataJSON())
    await route.fulfill({ headers: cors, json: { ok: true } })
  })
  await page.route('**/signin/email-password', (route) =>
    route.fulfill({
      status: route.request().method() === 'OPTIONS' ? 204 : 401,
      headers: cors,
      json: { error: 'invalid-email-password', message: 'invalid', status: 401 },
    }),
  )

  await page.goto('/auth/login')
  await expect.poll(() => events).toEqual([{ step: 'first_open', platform: 'web' }])

  await page.locator('#email').fill('personne@example.com')
  await page.locator('#password').fill('mauvais-mot-de-passe')
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click()
  await expect.poll(() => events).toHaveLength(2)
  expect(events[1]).toEqual({ step: 'auth_started', platform: 'web' })

  await page.goto('/auth/register')
  await expect(page.getByRole('button', { name: 'Créer mon compte' })).toBeVisible()
  expect(events).toHaveLength(2)
})
