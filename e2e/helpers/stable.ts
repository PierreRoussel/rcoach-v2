import { expect, type Page } from '@playwright/test'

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
  await page.waitForLoadState('networkidle').catch(() => undefined)
  await page.waitForTimeout(150)
}

/** Modales liées au compte de test (rappel d'essai…) : hors périmètre du test. */
export async function dismissAccountDialogs(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined)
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
