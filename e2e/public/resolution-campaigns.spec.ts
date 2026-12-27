import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

/** Date figée : la date d'arrivée simulée (et donc la capture) ne dépend pas du jour du run. */
const FIXED_NOW = new Date('2026-12-21T10:00:00')

test.describe('campagnes résolutions /objectif/*', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(FIXED_NOW)
  })

  test('perte de poids : lien du réel → questions → date → inscription', async ({ page }) => {
    await page.goto('/objectif/perte-de-poids?kg=8&utm_source=tiktok')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { name: 'Perdre 8 kg : en combien de temps ?' })).toBeVisible()
    await page.getByTestId('resolution-start').click()

    await expect(page.getByTestId('resolution-step-lossKg')).toBeVisible()
    await expect(page.getByTestId('funnel-value-lossKg')).toContainText('−8')
    await page.getByTestId('resolution-next').click()

    await expect(page.getByTestId('resolution-step-currentKg')).toBeVisible()
    await page.getByRole('button', { name: /Plus 0,5 kg/ }).click()
    await expect(page.getByTestId('funnel-value-currentKg')).toContainText('80,5')
    await page.getByTestId('resolution-next').click()

    await page.getByRole('radio', { name: /Équilibré/ }).click()

    await expect(page.getByTestId('resolution-calculating')).toBeVisible()
    await expect(page.getByTestId('resolution-date')).toHaveText('5 avril 2027')
    await expect(page.getByTestId('resolution-result')).toContainText('soit dans 15 semaines')

    const lead = await page.evaluate(() => JSON.parse(localStorage.getItem('rcoach-resolution-lead') ?? 'null'))
    expect(lead).toMatchObject({
      campaign: 'perte-de-poids',
      answers: { lossKg: 8, currentKg: 80.5, pace: 'equilibre' },
      weeks: 15,
      utm: { utm_source: 'tiktok' },
    })

    await expect(page).toHaveScreenshot('resolution-weight-result.png')

    const features = page.getByTestId('campaign-features')
    await expect(features).toContainText('Saisie des aliments 100 % gratuite')
    await expect(features.getByText('Coach anti-stagnation').locator('..')).toContainText('Premium · essai 7 j')

    await expect(page.getByTestId('resolution-google')).toHaveText(/Continuer avec Google/)
    await page.getByTestId('resolution-signup-email').click()
    await expect(page).toHaveURL(/\/auth\/register$/)
  })

  test('force : choix du mouvement et gain mensuel', async ({ page }) => {
    await page.goto('/objectif/force?kg=20&mouvement=squat')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { name: '+20 kg au squat : en combien de temps ?' })).toBeVisible()
    await page.getByTestId('resolution-start').click()

    await expect(page.getByRole('radio', { name: 'Squat' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: 'Squat' }).click()
    await page.getByTestId('resolution-next').click()
    await expect(page.getByTestId('funnel-value-gainKg')).toContainText('+20')
    await page.getByTestId('resolution-next').click()
    await page.getByRole('radio', { name: /Moins de 6 mois/ }).click()
    await page.getByRole('radio', { name: /3 séances/ }).click()

    const result = page.getByTestId('resolution-result')
    await expect(result).toContainText('+20 kg au squat dès le')
    await expect(result).toContainText('En moyenne par mois')
  })

  test('reprise : retour arrière garde les réponses', async ({ page }) => {
    await page.goto('/objectif/reprise')
    await prepareStablePage(page)

    await page.getByTestId('resolution-start').click()
    await page.getByRole('radio', { name: /plus de 2 ans/ }).click()
    await expect(page.getByTestId('resolution-step-focus')).toBeVisible()
    await page.getByRole('button', { name: 'Question précédente' }).click()
    await expect(page.getByRole('radio', { name: /plus de 2 ans/ })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: /plus de 2 ans/ }).click()
    await page.getByRole('radio', { name: /Me tonifier/ }).click()
    await page.getByRole('radio', { name: /^3 séances/ }).click()
    await page.getByRole('radio', { name: '30 minutes' }).click()

    await expect(page.getByTestId('resolution-result')).toContainText('Un corps plus tonique dès le')
    await expect(page.getByTestId('resolution-date')).toHaveText('15 mars 2027')
  })
})
