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
