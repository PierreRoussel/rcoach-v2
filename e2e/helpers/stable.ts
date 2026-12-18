import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Réseau au repos, borné : `networkidle` sans délai attend jusqu'au timeout du test
 * quand l'app interroge en continu (sous charge, la suite complète expirait ainsi
 * puis échouait sur l'action suivante, page fermée). Au-delà du délai, on continue :
 * les assertions qui suivent attendent elles-mêmes leur contenu.
 */
export async function waitForNetworkQuiet(page: Page, timeout = 5_000): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout }).catch(() => undefined)
}

/** Deux frames peintes : les styles injectés et le dernier rendu sont appliqués. */
export async function waitForPaint(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
}

/**
 * Attend qu'un élément ne bouge plus (animation JS, défilement automatique, tiroir
 * qui glisse, contenu chargé au-dessus) : boîte identique sur `samples` mesures
 * consécutives espacées de 100 ms.
 */
export async function waitForStableBox(locator: Locator, { timeout = 10_000, samples = 3 } = {}): Promise<void> {
  let previous = ''
  let streak = 0
  await expect
    .poll(
      async () => {
        const box = JSON.stringify(await locator.boundingBox())
        streak = box === previous && box !== 'null' ? streak + 1 : 0
        previous = box
        return streak >= samples - 1
      },
      { timeout, intervals: [100] },
    )
    .toBe(true)
}

/** Wait for network quiet + disable CSS animations for stable screenshots. */
export async function prepareStablePage(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        caret-color: transparent !important;
      }
    `,
  })
  await waitForNetworkQuiet(page, 15_000)
  await waitForPaint(page)
}

/** Modales liées au compte de test (rappel d'essai…) : hors périmètre du test. */
export async function dismissAccountDialogs(page: Page) {
  await waitForNetworkQuiet(page, 10_000)
  const later = page.getByRole('button', { name: 'Plus tard' })
  const shown = await later
    .waitFor({ state: 'visible', timeout: 3_000 })
    .then(() => true)
    .catch(() => false)
  if (shown) {
    await later.click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
}

/** Endpoint GraphQL Nhost réel : `https://<sub>.graphql.<region>.nhost.run/v1` (pas `/v1/graphql`). */
export const NHOST_GRAPHQL_URL = /\.graphql\.[^/]+\.nhost\.run\/v1$|\/v1\/graphql$/

/**
 * Date figée des captures qui affichent « aujourd'hui » (accueil, calendrier…) :
 * sans elle, la baseline change chaque jour. Passée, pour que l'access token
 * Nhost reste vu comme valide côté client.
 */
export const E2E_FIXED_NOW = new Date('2026-12-17T10:00:00')

/** Fige `Date` (les timers continuent) ; à appeler avant la première navigation. */
export async function freezeClock(page: Page, at: Date = E2E_FIXED_NOW): Promise<void> {
  await page.clock.setFixedTime(at)
}
