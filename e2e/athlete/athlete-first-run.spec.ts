import { expect, test } from '@playwright/test'

import { mockFreshAthlete } from '../helpers/athlete-empty'
import { enableTips, loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

/**
 * Premier lancement de l'espace athlète (compte neuf simulé : aucune séance, aucun repas,
 * aucune pesée, aucun objectif, aucun ami, sans coach ; mutations interceptées, aucun compte
 * créé) : chaque écran explique quoi faire et propose l'action suivante, sans compteur à 0
 * ni graphique vide. Mobile (375) et desktop (1440).
 */
const account = readLocalTestAccount()

test.describe('athlète — premier lancement, compte neuf', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test.beforeEach(async ({ page }, testInfo) => {
    await page.setViewportSize(
      testInfo.project.name.includes('mobile') ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    )
    await enableTips(page)
    await mockFreshAthlete(page)
    await loginWithLocalAccount(page, account!)
  })

  async function capture(page: import('@playwright/test').Page, name: string) {
    await prepareStablePage(page)
    await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true })
  }

  test('séances : modèles vides guidés, sans quota « 0/6 »', async ({ page }) => {
    await page.goto('/app/sessions')

    const empty = page.getByTestId('sessions-templates-empty')
    await expect(empty).toBeVisible({ timeout: 30_000 })
    await expect(empty).toContainText('Aucun modèle pour le moment')
    await expect(empty).toContainText('catalogue')
    await expect(empty.getByRole('button', { name: 'Créer une séance' })).toBeVisible()
    await expect(empty.getByRole('link', { name: 'Aide : faire une séance' })).toHaveAttribute(
      'href',
      /\/help\/athlete\/seance-active/,
    )
    await expect(page.getByText(/\(0\/\d+/)).toHaveCount(0)
    await capture(page, 'seances')
  })

  test('historique : démarrer ou importer Hevy / Strong, sans compteur à 0', async ({ page }) => {
    await page.goto('/app/sessions?tab=history')

    const empty = page.getByTestId('sessions-history-empty')
    await expect(empty).toBeVisible({ timeout: 30_000 })
    await expect(empty.getByRole('link', { name: 'Démarrer une séance' })).toHaveAttribute(
      'href',
      '/app/workout/active',
    )
    await expect(empty.getByRole('link', { name: 'Importer depuis Hevy ou Strong' })).toHaveAttribute(
      'href',
      '/app/import',
    )
    await expect(empty.getByRole('link', { name: 'Aide : historique et records' })).toBeVisible()
    await expect(page.getByTestId('sessions-history-count')).toHaveCount(0)
    await capture(page, 'historique')

    await empty.getByRole('link', { name: 'Importer depuis Hevy ou Strong' }).click()
    await expect(page).toHaveURL(/\/app\/import$/)
  })

  test('statistiques : un état vide au lieu des chiffres et graphiques vides', async ({ page }) => {
    await page.goto('/app/sessions?tab=stats')

    const firstRun = page.getByTestId('stats-first-run')
    await expect(firstRun).toBeVisible({ timeout: 30_000 })
    await expect(firstRun).toContainText('Pas encore de statistiques')
    await expect(firstRun.getByRole('link', { name: 'Démarrer une séance' })).toBeVisible()
    await expect(firstRun.getByRole('link', { name: 'Importer depuis Hevy ou Strong' })).toBeVisible()
    // Ni compteurs à zéro, ni calendrier ou volume vide, ni aperçu flouté derrière un paywall.
    await expect(page.getByText('Zones actives')).toHaveCount(0)
    await expect(page.getByText('Entraînement par semaine')).toHaveCount(0)
    await expect(page.getByText('Statistiques avancées')).toHaveCount(0)
    await capture(page, 'statistiques')
  })

  test('diète : configurer ses objectifs, même après « Plus tard »', async ({ page }) => {
    await page.goto('/app/diet')

    const wizard = page.getByRole('dialog', { name: 'Configurer votre nutrition' })
    await expect(wizard).toBeVisible({ timeout: 30_000 })
    await wizard.getByRole('button', { name: 'Plus tard' }).click()
    await expect(wizard).toBeHidden()

    const firstRun = page.getByTestId('diet-first-run')
    await expect(firstRun).toBeVisible()
    await expect(firstRun.getByRole('link', { name: 'Aide : journal alimentaire' })).toBeVisible()
    await capture(page, 'diete')

    await firstRun.getByRole('button', { name: 'Configurer mes objectifs' }).click()
    await expect(wizard).toBeVisible()
  })

  test('objectif poids : fixer un objectif, guide lié', async ({ page }) => {
    await page.goto('/app/goals')

    const firstRun = page.getByTestId('goals-first-run')
    await expect(firstRun).toBeVisible({ timeout: 30_000 })
    await expect(firstRun.getByRole('button', { name: 'Définir un objectif' })).toBeVisible()
    await expect(firstRun.getByRole('link', { name: 'Aide : objectifs et premiers pas' })).toHaveAttribute(
      'href',
      /\/help\/athlete\/demarrer/,
    )
    await capture(page, 'objectif')
  })

  test('fil vide : inviter un premier ami ouvre « Mon cercle », champ prêt', async ({ page }) => {
    await page.goto('/app/friends')

    const empty = page.getByTestId('feed-empty')
    await expect(empty).toBeVisible({ timeout: 30_000 })
    await expect(empty).toContainText('code ami')
    await expect(empty.getByRole('link', { name: 'Aide : amis et partage' })).toBeVisible()
    await capture(page, 'fil')

    await empty.getByRole('button', { name: 'Inviter un ami' }).click()
    await expect(page).toHaveURL(/tab=cercle/)
    await expect(page.locator('#friend-email')).toBeFocused()
  })

  test('profil et calendrier : pas de séries ni de planifications à 0', async ({ page }) => {
    await page.goto('/app/profile')
    await expect(page.getByRole('button', { name: 'Voir les badges' })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('profile-streaks')).toHaveCount(0)

    await page.goto('/app/planning')
    await expect(page.getByRole('heading', { name: 'Mon calendrier' })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Aucune séance planifiée.', { exact: false })).toBeVisible()
    await expect(page.getByTestId('planning-streaks')).toHaveCount(0)
    await expect(page.getByText('Planifications actives')).toHaveCount(0)
    await capture(page, 'calendrier')
  })
})
