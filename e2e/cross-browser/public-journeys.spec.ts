import { expect, test, type Page } from '@playwright/test'

/**
 * Parcours publics critiques joués sur chaque moteur (Chromium dans la suite normale,
 * Firefox et WebKit avec `PLAYWRIGHT_CROSS_BROWSER=1`). Sans capture : le rendu des
 * polices diffère d'un moteur à l'autre. Aucune requête n'atteint Nhost.
 */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, content-type',
  'access-control-allow-methods': '*',
}

type AuthReply = { status: number; json: unknown }

/** Backend simulé : `auth` répond aux formulaires, tout le reste est vide. Renvoie les corps reçus par `auth`. */
async function mockBackend(page: Page, auth?: AuthReply) {
  const submitted: Array<Record<string, unknown>> = []
  await page.route(/\.nhost\.run\//, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS })
      return
    }
    if (auth && /\/(signin|signup)\/email-password$/.test(request.url())) {
      submitted.push(request.postDataJSON() as Record<string, unknown>)
      await route.fulfill({ ...auth, headers: CORS })
      return
    }
    await route.fulfill({ json: { data: {} }, headers: CORS })
  })
  return submitted
}

/** Erreurs JavaScript non rattrapées : le premier signe d'une API absente d'un moteur. */
function collectPageErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
}

test.describe('parcours publics, tous navigateurs', () => {
  test('accueil : titre, appel à l’action et accès aux tarifs', async ({ page }) => {
    const errors = collectPageErrors(page)
    await mockBackend(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectNoHorizontalOverflow(page)

    await page.getByRole('contentinfo').getByRole('link', { name: 'Tarifs', exact: true }).click()
    await expect(page).toHaveURL(/\/tarifs$/)
    await expect(page.getByTestId('plan-premium')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('tarifs : bascule annuel / mensuel', async ({ page }) => {
    const errors = collectPageErrors(page)
    await mockBackend(page)
    await page.goto('/tarifs')
    await expect(page.getByTestId('premium-price')).toContainText('4,17 €')
    await page.getByRole('button', { name: 'Mensuel' }).click()
    await expect(page.getByTestId('premium-price')).toContainText('9,99 €')
    await expectNoHorizontalOverflow(page)
    expect(errors).toEqual([])
  })

  test('connexion refusée : message lisible, on reste sur la page', async ({ page }) => {
    const errors = collectPageErrors(page)
    const submitted = await mockBackend(page, {
      status: 401,
      json: { status: 401, error: 'invalid-email-password', message: 'Incorrect email or password' },
    })
    await page.goto('/auth/login')
    await page.locator('#email').fill('visiteur@example.com')
    await page.locator('#password').fill('mauvais-mot-de-passe')
    await page.getByRole('button', { name: 'Se connecter' }).click()

    await expect(page.getByText('Email ou mot de passe incorrect.')).toBeVisible()
    await expect(page).toHaveURL(/\/auth\/login/)
    expect(submitted).toEqual([{ email: 'visiteur@example.com', password: 'mauvais-mot-de-passe' }])
    expect(errors).toEqual([])
  })

  test('inscription : consentement requis, puis email à confirmer', async ({ page }) => {
    const errors = collectPageErrors(page)
    const submitted = await mockBackend(page, { status: 200, json: { session: null } })
    await page.goto('/auth/register')
    const submit = page.getByRole('button', { name: 'Créer mon compte' })
    await page.locator('#email').fill('visiteur@example.com')
    await page.locator('#password').fill('Motdepasse-2026!')
    await expect(submit).toBeDisabled()

    await page.getByRole('checkbox').first().click()
    await submit.click()
    await expect(page.getByText('Validez votre adresse pour activer le compte.')).toBeVisible()
    expect(submitted).toHaveLength(1)
    expect(submitted[0]).toMatchObject({ email: 'visiteur@example.com' })
    expect(errors).toEqual([])
  })

  test('calculateur BMR : résultat après calcul', async ({ page }) => {
    const errors = collectPageErrors(page)
    await mockBackend(page)
    await page.goto('/outils/bmr')
    await page.getByLabel('Âge (ans)').fill('30')
    await page.getByLabel('Taille (cm)').fill('180')
    await page.getByLabel('Poids (kg)').fill('80')
    await page.getByRole('button', { name: /Calculer le BMR/i }).click()
    // Séparateur de milliers : espace fine ou insécable selon le moteur.
    await expect(page.getByTestId('calculator-result')).toContainText(/1\s?780/)
    expect(errors).toEqual([])
  })

  test('adresse inconnue : page 404 avec retour vers le site', async ({ page }) => {
    const errors = collectPageErrors(page)
    await mockBackend(page)
    await page.goto('/page-qui-nexiste-pas')
    await expect(page.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeVisible()
    await page.getByRole('link', { name: /Calculateurs gratuits/ }).click()
    await expect(page).toHaveURL(/\/outils$/)
    expect(errors).toEqual([])
  })
})
