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

// `?previewRecap` n'existe que sur le serveur de développement.
test.describe('récap de fin de séance @serveur-dev', () => {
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

  test('record : trophée animé et annonce « Nouveau record »', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/workout/active?previewRecap=nowear')

    const tile = page.getByTestId('recap-tile-record')
    await expect(tile).toBeVisible({ timeout: 30_000 })
    await expect(tile.getByTestId('recap-record-trophy')).toBeVisible()
    await expect(tile.locator('.cele-pop')).toHaveCount(1)
    await expect(tile.getByRole('status')).toHaveText(/^Nouveau record : .+ kg × \d+, .+/)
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

test.describe('récap Bento depuis l’historique', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip récap historique')
  test.use({ viewport: { width: 390, height: 844 } })

  test('« Voir le récap » ouvre le récap d’une séance passée', async ({ page }) => {
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions?tab=history')
    await prepareStablePage(page)

    const menu = page.getByRole('button', { name: 'Actions de la séance' }).first()
    test.skip((await menu.count()) === 0, 'Aucune séance dans l’historique du compte de test')
    await menu.click()
    await page.getByRole('menuitem', { name: 'Voir le récap' }).click()

    await expect(page).toHaveURL(/\/app\/workouts\/[^/?]+\?recap=1/)
    const screen = page.getByTestId('workout-recap-screen')
    await expect(screen).toBeVisible({ timeout: 15_000 })
    // Déjà sur la page détail : pas de lien vers le détail des séries.
    await expect(screen.getByRole('button', { name: 'Voir le détail des séries' })).toHaveCount(0)
    await expect(screen).toHaveScreenshot('recap-historique.png', {
      fullPage: true,
      mask: [screen],
      maxDiffPixelRatio: 0.2,
    })

    await screen.getByRole('button', { name: 'Partager ma séance' }).click()
    await expect(page.getByTestId('story-photo')).toBeVisible()
    await page.keyboard.press('Escape')

    await screen.getByRole('button', { name: 'Fermer' }).click()
    await expect(page.getByTestId('workout-recap-screen')).toHaveCount(0)
    await expect(page).not.toHaveURL(/recap=1/)
  })
})
