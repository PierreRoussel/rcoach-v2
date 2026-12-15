import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const NO_WEAR_TILES = [
  'recap-tile-tonnage',
  'recap-tile-density',
  'recap-tile-record',
  'recap-tile-workrest',
  'recap-tile-muscles',
  'recap-tile-progression',
]
const WEAR_ONLY_TILES = ['recap-tile-heart', 'recap-tile-load', 'recap-tile-zones']

test.describe('récap de fin de séance', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip récap auth')
  test.use({ viewport: { width: 390, height: 844 } })

  test('sans montre : tuiles de base, aucune mention de bpm', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/workout/active?previewRecap=nowear')
    await prepareStablePage(page)

    const screen = page.getByTestId('workout-recap-screen')
    await expect(screen).toBeVisible()
    await expect(screen).toHaveAttribute('data-wear', 'false')
    for (const tile of NO_WEAR_TILES) {
      await expect(page.getByTestId(tile)).toBeVisible()
    }
    for (const tile of WEAR_ONLY_TILES) {
      await expect(page.getByTestId(tile)).toHaveCount(0)
    }
    await expect(screen).not.toContainText('bpm')
    await expect(page.getByTestId('recap-source')).toHaveText('Sans montre')
    await expect(screen).toHaveScreenshot('recap-sans-montre.png', { fullPage: true })
  })

  test('avec montre : toutes les tuiles + cardio', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/workout/active?previewRecap=wear')
    await prepareStablePage(page)

    const screen = page.getByTestId('workout-recap-screen')
    await expect(screen).toHaveAttribute('data-wear', 'true')
    for (const tile of [...NO_WEAR_TILES, ...WEAR_ONLY_TILES]) {
      await expect(page.getByTestId(tile)).toBeVisible()
    }
    await expect(screen).toHaveScreenshot('recap-avec-montre.png', { fullPage: true })
  })

  test('avec montre : Effort comparé à la moyenne sur 4 semaines', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/workout/active?previewRecap=wear')
    await prepareStablePage(page)

    await expect(page.getByTestId('workout-recap-screen')).toHaveAttribute('data-wear', 'true')
    await expect(page.getByTestId('recap-hero-caption')).toHaveText(
      /^[+−-]\d+(,\d)? vs ta moyenne sur 4 semaines$/,
    )
  })

  test('les célébrations passent avant le récap', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/workout/active?previewWorkoutCelebration=weekly_streak&previewWeeklyStreak=4')
    await prepareStablePage(page)

    await expect(page.getByText('Semaine lancée', { exact: false })).toBeVisible()
    await expect(page.getByTestId('workout-recap-screen')).toHaveCount(0)
    await page.getByRole('button', { name: 'Continuer' }).click()
    await expect(page.getByTestId('workout-recap-screen')).toBeVisible()
  })

  test('partage : stories photo et data', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/workout/active?previewRecap=wear')
    await prepareStablePage(page)

    await page.getByRole('button', { name: 'Partager ma séance' }).click()
    await expect(page.getByTestId('story-photo')).toBeVisible()
    await expect(page.getByTestId('story-photo')).toHaveScreenshot('story-photo-avec.png')
    await page.getByTestId('share-story-data').click()
    await expect(page.getByTestId('story-data')).toBeVisible()
    await expect(page.getByTestId('story-data')).toHaveScreenshot('story-data-avec.png')
  })
})
