import { expect, test } from '@playwright/test'

import { mockAdaptiveData } from '../helpers/adaptive-target'
import {
  loginWithLocalAccount,
  readLocalTestAccount,
  suppressTrialReminders,
} from '../helpers/auth'

/**
 * Annonce plein écran « Votre métabolisme est estimé » : ouverte par la pesée qui rend
 * l'estimation possible, elle propose la nouvelle cible calorique. Données simulées
 * (`mockAdaptiveData`) : le compte de test n'est jamais modifié.
 */
const account = readLocalTestAccount()

test.describe('annonce du métabolisme estimé', () => {
  test.skip(!account, 'Pas de compte de test — skip annonce du métabolisme')
  test.use({ viewport: { width: 390, height: 844 } })

  test('une pesée déclenche l’annonce, l’acceptation enregistre la cible', async ({ page }, testInfo) => {
    await suppressTrialReminders(page)
    const state = await mockAdaptiveData(page, {
      loggedDays: 21,
      kcalPerDay: 1900,
      kgPerWeek: -0.9,
      lastWeighInDaysAgo: 8,
    })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/goals')

    const card = page.getByTestId('adaptive-calorie-target')
    await expect(card.getByTestId('adaptive-calorie-target-proposal')).toBeVisible({ timeout: 30_000 })
    const overlay = page.getByRole('dialog', { name: 'Votre métabolisme estimé' })
    // Dernière pesée trop ancienne : rien ne s'ouvre avant la nouvelle pesée.
    await page.waitForTimeout(2_500)
    await expect(overlay).toHaveCount(0)

    await page.getByRole('button', { name: /Diminuer/ }).first().click()
    await expect(overlay).toBeVisible({ timeout: 15_000 })
    await expect(overlay.getByRole('heading', { name: 'Votre métabolisme est estimé' })).toBeVisible()
    await expect(overlay).toContainText('21 jours de repas notés')
    await expect(overlay.getByTestId('metabolism-insight-value')).toContainText(/entre .* et .*kcal/)
    await page.screenshot({ path: testInfo.outputPath('metabolism-1-estimate.png') })

    await overlay.getByRole('button', { name: 'Suivant' }).click()
    await expect(overlay.getByRole('heading', { name: 'On ajuste votre objectif ?' })).toBeInViewport()
    await expect(overlay.getByTestId('metabolism-insight-target')).toContainText(/1\s900/)
    // 2 050 kcal pour une dépense d'environ 2 890 : −0,8 kg par semaine.
    await expect(overlay.getByTestId('metabolism-insight-expected-change')).toHaveText(/−0,8\skg\/sem/)
    const accept = overlay.getByRole('button', { name: /Passer à .*kcal/ })
    await expect(accept).toBeInViewport({ ratio: 1 })
    await page.waitForTimeout(700)
    await page.screenshot({ path: testInfo.outputPath('metabolism-2-target.png') })
    await accept.click()

    await expect(overlay).toHaveCount(0)
    expect(state.upserts).toHaveLength(1)
    expect(state.upserts[0]).toBeGreaterThan(1900)
    // La carte de la page suit la même décision : pas de second ajustement proposé.
    await expect(card.getByTestId('adaptive-calorie-target-cooldown')).toContainText('Objectif ajusté à')
  })

  test('« Plus tard » ne change rien et l’annonce ne revient pas au rechargement', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await suppressTrialReminders(page)
    const state = await mockAdaptiveData(page, { loggedDays: 21, kcalPerDay: 1900, kgPerWeek: -0.9 })
    await loginWithLocalAccount(page, account!)

    const overlay = page.getByRole('dialog', { name: 'Votre métabolisme estimé' })
    await expect(overlay).toBeVisible({ timeout: 30_000 })
    await overlay.getByRole('button', { name: 'Suivant' }).click()
    const later = overlay.getByRole('button', { name: 'Plus tard' })
    await expect(later).toBeInViewport({ ratio: 1 })
    await page.waitForTimeout(700)
    await page.screenshot({ path: testInfo.outputPath('metabolism-small-2.png') })
    await later.click()
    await expect(overlay).toHaveCount(0)
    expect(state.upserts).toEqual([])

    await page.goto('/app/goals')
    await expect(page.getByTestId('adaptive-calorie-target-proposal')).toBeVisible({ timeout: 30_000 })
    await page.waitForTimeout(2_500)
    await expect(overlay).toHaveCount(0)
  })

  test('petit écran : cible déjà bonne, puis sans objectif de poids', async ({ page, context }, testInfo) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await suppressTrialReminders(page)
    // 2 000 kcal/j et −0,5 kg/sem : la cible est déjà la bonne.
    await mockAdaptiveData(page, { loggedDays: 21, kcalPerDay: 2000, kgPerWeek: -0.5 })
    await loginWithLocalAccount(page, account!)
    const overlay = page.getByRole('dialog', { name: 'Votre métabolisme estimé' })
    await expect(overlay).toBeVisible({ timeout: 30_000 })
    await expect(overlay.getByRole('heading', { name: 'Votre métabolisme est estimé' })).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath('metabolism-small-1.png') })
    await overlay.getByRole('button', { name: 'Suivant' }).click()
    await expect(overlay.getByRole('heading', { name: 'Votre objectif est le bon' })).toBeInViewport({ ratio: 1 })
    await expect(overlay.getByRole('button', { name: 'Continuer' })).toBeInViewport({ ratio: 1 })

    const second = await context.newPage()
    await second.setViewportSize({ width: 360, height: 640 })
    await suppressTrialReminders(second)
    await second.addInitScript(() => {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('metabolism-announcement:')) localStorage.removeItem(key)
      }
    })
    const state = await mockAdaptiveData(second, {
      loggedDays: 21,
      kcalPerDay: 2000,
      kgPerWeek: -0.5,
      withoutGoal: true,
    })
    await second.goto('/app')
    const noGoal = second.getByRole('dialog', { name: 'Votre métabolisme estimé' })
    await expect(noGoal).toBeVisible({ timeout: 30_000 })
    await noGoal.getByRole('button', { name: 'Suivant' }).click()
    await expect(noGoal.getByRole('link', { name: 'Définir un objectif' })).toBeInViewport({ ratio: 1 })
    await second.waitForTimeout(700)
    await second.screenshot({ path: testInfo.outputPath('metabolism-small-no-goal.png') })
    await noGoal.getByRole('link', { name: 'Définir un objectif' }).click()
    await expect(second).toHaveURL(/\/app\/goals/)
    expect(state.upserts).toEqual([])
  })
})
