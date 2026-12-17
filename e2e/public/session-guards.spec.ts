import { test, expect } from '@playwright/test'

/**
 * Gardes de session sans compte : liens profonds vers la séance active et l'ERP coach
 * lorsqu'aucune session n'existe (ou qu'elle a été effacée, ex. après déconnexion).
 */
test.describe('gardes de session (non connecté)', () => {
  test('lien profond vers la séance active → login avec retour', async ({ page }) => {
    await page.goto('/app/workout/active')
    await expect(page).toHaveURL(/\/auth\/login\?returnTo=%2Fapp%2Fworkout%2Factive/, {
      timeout: 30_000,
    })
    await expect(page.getByText('Something went wrong')).toHaveCount(0)
  })

  test('ERP coach sans session → landing coach, jamais l’ERP', async ({ page }) => {
    await page.goto('/coach/clients')
    await expect(page).toHaveURL(/\/pour-les-coachs/, { timeout: 30_000 })
  })

  test('session locale corrompue → login sans écran d’erreur', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('nhostSession', '{pas du json')
    })
    await page.goto('/app')
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 30_000 })
    await expect(page.getByText('Something went wrong')).toHaveCount(0)
  })
})
