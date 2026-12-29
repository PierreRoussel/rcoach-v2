import { expect, test } from '@playwright/test'

import { mockAdaptiveData, suppressMetabolismAnnouncement } from '../helpers/adaptive-target'
import {
  loginWithLocalAccount,
  readLocalTestAccount,
  suppressTrialReminders,
} from '../helpers/auth'
import { dismissAccountDialogs } from '../helpers/stable'

/**
 * Objectif poids : carte « Ajuster mon objectif » (objectif calorique adaptatif, Premium).
 * Abonnement, objectif, pesées, journal et réglages nutrition sont simulés ; l'enregistrement
 * de la nouvelle cible est intercepté : le compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()

test.describe('objectif poids : objectif calorique adaptatif', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip objectif adaptatif')
  test.use({ viewport: { width: 390, height: 844 } })

  test('perte trop rapide : la carte explique, propose +150 kcal et l’acceptation enregistre la cible', async ({ page }, testInfo) => {
    await suppressTrialReminders(page)
    await suppressMetabolismAnnouncement(page)
    // 1 500 kcal/j et −1,5 kg/sem : dépense ≈ 3 150 kcal, proposition bornée à 1 650.
    const state = await mockAdaptiveData(page, { loggedDays: 21, kcalPerDay: 1500, kgPerWeek: -1.5 })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/goals')
    await dismissAccountDialogs(page)

    const card = page.getByTestId('adaptive-calorie-target')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(card.getByRole('heading', { name: 'Ajuster mon objectif' })).toBeVisible()
    await expect(card.getByTestId('adaptive-calorie-target-explanation')).toContainText(
      'vous avez mangé en moyenne 1 500 kcal par jour',
    )
    await expect(card.getByTestId('adaptive-calorie-target-explanation')).toContainText('−1,5 kg par semaine')
    await expect(card.getByTestId('adaptive-calorie-target-proposal')).toContainText('(−0,5 kg/sem)')
    await expect(card.getByTestId('adaptive-calorie-target-proposal')).toContainText('1 650 kcal')
    await expect(card).toContainText('pas un avis médical')
    await card.scrollIntoViewIfNeeded()
    await card.screenshot({ path: testInfo.outputPath('adaptive-calorie-target-suggest.png') })

    await card.getByRole('button', { name: /Accepter 1\s650 kcal/ }).click()
    await expect(card.getByTestId('adaptive-calorie-target-cooldown')).toContainText(
      'Objectif ajusté à 1 650 kcal',
    )
    expect(state.upserts).toEqual([1650])
  })

  test('pas assez de données : la carte guide sans rien proposer', async ({ page }, testInfo) => {
    await suppressTrialReminders(page)
    await suppressMetabolismAnnouncement(page)
    const state = await mockAdaptiveData(page, { loggedDays: 9, kcalPerDay: 2000, kgPerWeek: -0.5 })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/goals')
    await dismissAccountDialogs(page)

    const card = page.getByTestId('adaptive-calorie-target')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(card.getByTestId('adaptive-calorie-target-insufficient')).toContainText(
      'Pas encore assez de données (9 jours sur 14)',
    )
    await expect(card).toContainText('Notez tous vos repas pendant encore 5 jours.')
    await expect(card.getByRole('button', { name: /Accepter/ })).toHaveCount(0)
    expect(state.upserts).toEqual([])
    await card.screenshot({ path: testInfo.outputPath('adaptive-calorie-target-insufficient.png') })
  })
})
