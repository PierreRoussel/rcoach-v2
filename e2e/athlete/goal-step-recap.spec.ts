import { expect, test } from '@playwright/test'

import { suppressMetabolismAnnouncement } from '../helpers/adaptive-target'
import {
  loginWithLocalAccount,
  readLocalTestAccount,
  suppressTrialReminders,
} from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'
import { mockWeightGoal } from '../helpers/weight-goal'

/**
 * SPEC-ATH-006 : récap plein écran à chaque étape franchie. Objectif, pesées et activité
 * simulés, mutations interceptées : le compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()

test.describe('objectif poids : récap d’étape', () => {
  test.skip(!account, 'Pas de compte de test — skip récap d’étape')

  for (const height of [844, 640]) {
    test(`la pesée qui franchit une étape ouvre le récap, une seule fois (${height} px)`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: height === 640 ? 360 : 390, height })
      await suppressTrialReminders(page)
      await suppressMetabolismAnnouncement(page)
      // Étapes : 80, 78, 76, 74, 72. Encore 0,1 kg avant 76.
      await mockWeightGoal(page, {
        startKg: 82,
        currentKg: 76.1,
        targetKg: 72,
        startedDaysAgo: 84,
        arrivalInDays: 60,
        tier: 'free',
      })
      await loginWithLocalAccount(page, account!)
      await page.goto('/app/goals')
      await dismissAccountDialogs(page)
      const card = page.getByTestId('weight-goal-path-card')
      await expect(card).toContainText('Plus que 0,1 kg avant 76,0 kg', { timeout: 30_000 })

      // Étapes déjà franchies avant l'arrivée du récap : rien ne s'ouvre.
      const recap = page.getByRole('dialog', { name: 'Étape franchie' })
      await page.waitForTimeout(1_500)
      await expect(recap).toHaveCount(0)

      await page.getByRole('button', { name: /Diminuer/ }).first().click()
      await expect(recap).toBeVisible({ timeout: 15_000 })
      await expect(recap).toContainText('Étape 3 sur 5 franchie')
      await expect(recap.getByRole('heading', { name: '76,0 kg' })).toBeInViewport()
      // Le palier de 500 g ne s'ajoute pas au récap.
      await expect(page.getByRole('dialog', { name: 'Palier atteint' })).toHaveCount(0)
      await page.waitForTimeout(700)
      await page.screenshot({ path: testInfo.outputPath('recap-1-etape.png') })

      await recap.getByRole('button', { name: 'Suivant' }).click()
      const stats = recap.getByTestId('goal-step-recap-stats')
      await expect(stats.getByRole('heading', { name: /^−2,0 kg en \d+ semaines$/ })).toBeInViewport()
      await expect(stats).toContainText('11séances terminées')
      await expect(stats).toContainText('24jours de repas notés')
      await expect(stats).toContainText('Prochaine étape : 74,0 kg')
      await page.waitForTimeout(700)
      await page.screenshot({ path: testInfo.outputPath('recap-2-chiffres.png') })
      await stats.getByRole('button', { name: 'Continuer' }).click()
      await expect(recap).toHaveCount(0)

      // Remonter puis repasser l'étape ne la refête pas.
      await page.getByRole('button', { name: /Augmenter/ }).first().click()
      await expect(card).toContainText('Plus que 0,1 kg avant 76,0 kg')
      await page.getByRole('button', { name: /Diminuer/ }).first().click()
      await expect(card).toContainText('Plus que 2,0 kg avant 74,0 kg')
      await page.waitForTimeout(1_500)
      await expect(recap).toHaveCount(0)
    })
  }
})
