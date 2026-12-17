import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'

const coachAccount = readLocalCoachTestAccount()
const UNKNOWN_ID = '00000000-0000-4000-8000-00000000dead'

/** Fiche, programme ou prescription introuvable : une action de sortie, jamais une impasse. */
test.describe('coach — pages introuvables', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  const cases = [
    { path: `/coach/clients/${UNKNOWN_ID}`, action: 'Voir mes clients', back: /\/coach\/clients$/ },
    { path: `/coach/programs/${UNKNOWN_ID}`, action: 'Retour aux programmes', back: /\/coach\/programs(\?.*)?$/ },
    {
      path: `/coach/prescriptions/${UNKNOWN_ID}`,
      action: 'Retour aux programmes',
      back: /\/coach\/programs(\?.*)?$/,
    },
  ]

  test('chaque page introuvable propose un retour', async ({ page }) => {
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })

    for (const { path, action, back } of cases) {
      await page.goto(path)
      const deadEnd = page.getByTestId('coach-dead-end')
      await expect(deadEnd).toBeVisible({ timeout: 30_000 })
      await deadEnd.getByRole('link', { name: action }).click()
      await expect(page).toHaveURL(back)
    }
  })
})
