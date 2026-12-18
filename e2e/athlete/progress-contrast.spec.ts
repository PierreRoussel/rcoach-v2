import { expect, test, type Page } from '@playwright/test'

import { fillContrastRatio } from '../helpers/a11y'
import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

// WCAG 1.4.11 : le remplissage des jauges (`Progress`) est un élément graphique porteur
// d'information → ≥ 3:1 sur sa piste, en Crème (clair) comme en Obsidienne (sombre).
const account = readLocalTestAccount()

const COLOR_MODES = ['light', 'dark'] as const

async function useColorMode(page: Page, colorMode: (typeof COLOR_MODES)[number]) {
  await page.addInitScript((mode) => {
    localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: mode }))
  }, colorMode)
}

test.describe('jauges lisibles (contraste ≥ 3:1)', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip contraste des jauges')

  for (const colorMode of COLOR_MODES) {
    test(`Diète et Objectifs — ${colorMode === 'light' ? 'Crème' : 'Obsidienne'}`, async ({ page }) => {
      await useColorMode(page, colorMode)
      await loginWithLocalAccount(page, account!)
      await dismissAccountDialogs(page)

      let checked = 0
      // Diète : tuile Objectif de poids ; Objectifs : jauge « Progression vers la cible » (Progress par défaut).
      for (const path of ['/app/diet', '/app/goals']) {
        await page.goto(path)
        await prepareStablePage(page)
        const fills = page.locator('[data-slot="progress-indicator"]:visible')
        await expect(fills.first()).toBeVisible({ timeout: 20_000 })
        const count = await fills.count()
        for (let index = 0; index < count; index += 1) {
          expect(await fillContrastRatio(fills.nth(index)), `${path} jauge ${index + 1}`).toBeGreaterThanOrEqual(3)
          checked += 1
        }
      }
      expect(checked).toBeGreaterThan(1)
    })
  }
})
