import { expect, test } from '@playwright/test'

/** La fonction `client-error` est interceptée : rien n'est enregistré. */
test('erreurs : une erreur non gérée est signalée une fois, sans donnée personnelle', async ({ page }) => {
  const reports: Array<Record<string, string>> = []
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }
  await page.addInitScript(() => Object.assign(window, { __rcoachErrorTest: true }))
  await page.route('**/client-error', async (route) => {
    if (route.request().method() === 'POST') reports.push(route.request().postDataJSON())
    // Réponse en échec : l'app ne doit ni réessayer ni signaler son propre envoi.
    await route.fulfill({ status: route.request().method() === 'POST' ? 500 : 204, headers: cors })
  })

  await page.goto('/auth/login?returnTo=%2Fapp')
  await expect(page.locator('#email')).toBeVisible()
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) setTimeout(() => { throw new Error('panne pour personne@example.com, 82 kg') })
    setTimeout(() => void Promise.reject(new Error('rejet')))
  })

  await expect.poll(() => reports.length).toBe(2)
  expect(reports.find((report) => report.source === 'window')).toMatchObject({
    platform: 'web',
    message: 'Error: panne pour <email>, N kg',
    route: '/auth/login',
  })
  expect(reports.find((report) => report.source === 'promise')?.message).toBe('Error: rejet')
  expect(JSON.stringify(reports)).not.toMatch(/personne@|returnTo|82/)
})
