import { expect, test, type Page } from '@playwright/test'

import {
  loginWithLocalAccount,
  readLocalTestAccount,
  suppressTrialReminders,
} from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'
import { suppressMetabolismAnnouncement } from '../helpers/adaptive-target'
import { mockWeightGoal, type WeightGoalScenario } from '../helpers/weight-goal'

/**
 * SPEC-ATH-006 : chemin vers l'objectif de poids (étapes franchies, prochaine étape, cible).
 * Objectif, pesées et abonnement simulés, mutations interceptées.
 */
const account = readLocalTestAccount()

const LOSING: WeightGoalScenario = {
  startKg: 82,
  currentKg: 77.4,
  targetKg: 72,
  startedDaysAgo: 63,
  arrivalInDays: 77,
  tier: 'premium',
}

async function openGoals(page: Page, scenario: WeightGoalScenario) {
  await suppressTrialReminders(page)
  await suppressMetabolismAnnouncement(page)
  await mockWeightGoal(page, scenario)
  await loginWithLocalAccount(page, account!)
  await page.goto('/app/goals')
  await dismissAccountDialogs(page)
  const card = page.getByTestId('weight-goal-path-card')
  await expect(card).toBeVisible({ timeout: 30_000 })
  return card
}

test.describe('objectif poids : chemin vers la cible', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip chemin objectif')
  test.use({ viewport: { width: 390, height: 844 } })

  test('perte : étapes franchies, prochaine étape et dates Premium', async ({ page }, testInfo) => {
    const card = await openGoals(page, LOSING)

    await expect(card).toContainText('Votre chemin vers 72,0 kg')
    await expect(card).toContainText('Plus que 1,4 kg avant 76,0 kg')
    await expect(card).toContainText('Déjà 4,6 kg sur 10,0 kg')
    await expect(card.getByRole('listitem')).toHaveText([
      '80,0 kg, franchie',
      '78,0 kg, franchie',
      '76,0 kg, prochaine étape',
      '74,0 kg, à venir',
      '72,0 kg, à venir',
    ])
    await expect(card).toContainText('Prochaine étape vers le')
    await expect(card).toContainText('Objectif visé le')
    await card.screenshot({ path: testInfo.outputPath('chemin-perte.png') })
  })

  test('gratuit : le chemin est visible, les dates restent verrouillées', async ({ page }, testInfo) => {
    const card = await openGoals(page, { ...LOSING, tier: 'free' })

    await expect(card).toContainText('Plus que 1,4 kg avant 76,0 kg')
    await expect(card.locator('svg text', { hasText: 'Objectif' })).toBeVisible()
    await expect(card.locator('svg text', { hasText: 'Vers le' })).toHaveCount(0)
    await expect(card.getByRole('button', { name: 'Débloquer la projection', exact: true })).toBeVisible()
    await card.screenshot({ path: testInfo.outputPath('chemin-gratuit.png') })
  })

  test('prise de masse : le chemin monte vers la cible', async ({ page }, testInfo) => {
    const card = await openGoals(page, {
      startKg: 70,
      currentKg: 72.6,
      targetKg: 76,
      startedDaysAgo: 70,
      arrivalInDays: 95,
      tier: 'premium',
    })

    await expect(card).toContainText('Plus que 1,4 kg avant 74,0 kg')
    await card.screenshot({ path: testInfo.outputPath('chemin-prise.png') })
  })

  test('à quelques jours du but : dernière étape, aujourd’hui et la cible restent distincts', async ({ page }, testInfo) => {
    const card = await openGoals(page, {
      ...LOSING,
      currentKg: 72.4,
      startedDaysAgo: 140,
      arrivalInDays: 6,
    })

    await expect(card).toContainText('Plus que 0,4 kg avant votre objectif')
    const today = await card.locator('svg text', { hasText: 'Aujourd’hui' }).boundingBox()
    const target = await card.locator('svg text', { hasText: 'Vers le' }).boundingBox()
    expect(today!.y + today!.height).toBeLessThanOrEqual(target!.y)
    await card.screenshot({ path: testInfo.outputPath('chemin-presque.png') })
  })
})
