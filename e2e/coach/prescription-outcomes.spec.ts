import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach : prévu / fait des séances prescrites', () => {
  test('la fiche client ouvre le détail prévu / fait', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')
    await dismissAccountDialogs(page)

    const row = page.getByTestId('coach-portfolio-row').filter({ hasNotText: 'Moi-même' }).first()
    test.skip((await row.count()) === 0, 'Aucun client actif sur le compte coach')
    await row.click()
    await expect(page.getByTestId('coach-client-detail')).toBeVisible()

    const tile = page.getByTestId('client-tile-prescription-outcomes')
    test.skip((await tile.count()) === 0, 'Aucune séance coach réalisée par ce client')
    await tile.getByTestId('prescription-outcome-row').first().click()
    await expect(page.getByTestId('prescription-diff')).toContainText('Prévu')
    await expect(page.getByTestId('prescription-diff')).toContainText('Fait')
  })
})
