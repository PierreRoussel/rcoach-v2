import { expect, test } from '@playwright/test'

import {
  loginWithLocalAccount,
  readLocalTestAccount,
  suppressTrialReminders,
} from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'
import { mockWeightGoal } from '../helpers/weight-goal'

/**
 * SPEC-LEGAL-004 : mention « estimation » à côté de la projection de poids. Objectif,
 * pesée, mensurations et réglages nutrition simulés ; toute mutation GraphQL est
 * interceptée (le compte de test n'est jamais modifié).
 */
const account = readLocalTestAccount()

const ESTIMATE_NOTICE = 'Estimation, ne remplace pas l’avis d’un professionnel de santé.'

test.describe('mentions « estimation » (SPEC-LEGAL-004)', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip mentions estimation')
  test.use({ viewport: { width: 390, height: 844 } })

  test('projection de poids : mention à côté de la date visée', async ({ page }) => {
    await suppressTrialReminders(page)
    await mockWeightGoal(page, {
      startKg: 80,
      currentKg: 76,
      targetKg: 70,
      startedDaysAgo: 88,
      arrivalInDays: 120,
    })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/goals')
    await dismissAccountDialogs(page)

    const projectionCard = page.locator('[data-slot="card"]').filter({ hasText: 'Projection basée sur votre plan' })
    await expect(projectionCard).toBeVisible({ timeout: 30_000 })
    await expect(projectionCard.getByTestId('estimate-notice')).toHaveText(ESTIMATE_NOTICE)
  })
})
