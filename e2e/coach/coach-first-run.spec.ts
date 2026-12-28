import { expect, test } from '@playwright/test'

import { enableTips, loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { mockEmptyCoachPortfolio } from '../helpers/coach-empty'
import { prepareStablePage } from '../helpers/stable'

/**
 * Premier lancement de l'espace coach (portefeuille vide simulé, aucune écriture) :
 * chaque écran explique quoi faire et propose l'action suivante, sans chiffres à zéro
 * ni graphique vide. Desktop (1440) et mobile (375).
 */
const coachAccount = readLocalCoachTestAccount()

test.describe('coach — premier lancement, portefeuille vide', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test.beforeEach(async ({ page }, testInfo) => {
    await page.setViewportSize(
      testInfo.project.name.includes('mobile') ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    )
    await enableTips(page)
    await mockEmptyCoachPortfolio(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
  })

  test('tableau de bord : parcours de démarrage et invitation, sans compteurs à zéro', async ({ page }) => {
    await page.goto('/coach')

    const steps = page.getByTestId('coach-dashboard-next-steps')
    await expect(steps).toBeVisible({ timeout: 30_000 })
    const items = steps.getByTestId('coach-next-steps').locator('li')
    // Ordre logique : inviter → modèle de séance → programme.
    await expect(items).toHaveCount(3)
    await expect(items.nth(0)).toContainText('Inviter un premier client')
    await expect(items.nth(0)).toContainText('code d’invitation')
    await expect(items.nth(0)).toHaveAttribute('aria-current', 'step')
    await expect(items.nth(1)).toContainText('Créer un modèle de séance')
    await expect(items.nth(1).getByRole('link').first()).toHaveAttribute('href', '/coach/programs?tab=modeles')
    await expect(items.nth(2)).toContainText('Construire un programme')
    await expect(steps).toContainText('Trois étapes pour lancer votre espace coach.')
    // Aucune étape faite : pas de barre de progression à 0 %.
    await expect(steps.getByRole('progressbar')).toHaveCount(0)

    const firstRun = page.getByTestId('coach-dashboard-first-run')
    await expect(firstRun).toContainText('Aucun client pour l’instant')
    await expect(firstRun.getByRole('link', { name: 'Aide : inviter et gérer ses clients' })).toBeVisible()

    // Ni compteurs à zéro, ni message sans destinataire, ni activité vide.
    await expect(page.getByText('Clients actifs', { exact: true })).toBeHidden()
    await expect(page.getByTestId('coach-post-composer')).toHaveCount(0)
    await expect(page.getByTestId('coach-activity-card')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Écrire à mes clients' })).toHaveCount(0)

    await prepareStablePage(page)
    await page.screenshot({ path: test.info().outputPath('tableau-de-bord.png'), fullPage: true })

    await firstRun.getByRole('link', { name: 'Inviter un client' }).click()
    await expect(page).toHaveURL(/\/coach\/clients$/)
    const empty = page.getByTestId('coach-clients-empty')
    await expect(empty).toContainText('code d’invitation')
    await empty.getByRole('button', { name: 'Saisir un email' }).click()
    await expect(page.locator('#clientEmail')).toBeFocused()
  })

  test('programmes : commencer par un modèle de séance', async ({ page }) => {
    await page.goto('/coach/programs')

    const firstRun = page.getByTestId('coach-programs-first-run')
    await expect(firstRun).toBeVisible({ timeout: 30_000 })
    await expect(firstRun).toContainText('Votre premier programme')
    await expect(firstRun.getByRole('link', { name: 'Aide : créer un modèle de séance' })).toBeVisible()
    await expect(page.getByText('Brouillons', { exact: true })).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Chez vos clients' })).toBeHidden()

    await prepareStablePage(page)
    await page.screenshot({ path: test.info().outputPath('programmes.png'), fullPage: true })

    await firstRun.getByRole('button', { name: 'Créer un modèle de séance' }).click()
    await expect(page).toHaveURL(/tab=modeles/)
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test('nouveau programme : sans client, brouillon expliqué et invitation proposée', async ({ page }) => {
    await page.goto('/coach/programs/new')
    await page.getByRole('combobox', { name: 'Client' }).click({ timeout: 30_000 })
    const none = page.getByTestId('coach-client-combobox-none')
    await expect(none).toContainText('il restera en brouillon')
    await expect(none.getByRole('link', { name: 'Inviter un client' })).toHaveAttribute('href', '/coach/clients')
  })

  test('statistiques : « pas encore de données » au lieu de chiffres et graphiques vides', async ({ page }) => {
    await page.goto('/coach/analytics')

    const firstRun = page.getByTestId('coach-analytics-first-run')
    await expect(firstRun).toBeVisible({ timeout: 30_000 })
    await expect(firstRun).toContainText('Pas encore de données')
    await expect(firstRun.getByRole('link', { name: 'Inviter un client' })).toHaveAttribute('href', '/coach/clients')
    await expect(firstRun.getByRole('link', { name: 'Aide : statistiques des clients' })).toBeVisible()
    await expect(page.getByTestId('coach-clients-attention')).toBeHidden()
    await expect(page.getByText('Volume par client')).toBeHidden()
    await expect(page.getByText('Séances récentes', { exact: true })).toBeHidden()
    // La rétention garde son propre état vide explicite.
    await expect(page.getByText('Pas encore de client suivi.', { exact: false })).toBeVisible()

    await prepareStablePage(page)
    await page.screenshot({ path: test.info().outputPath('statistiques.png'), fullPage: true })
  })

  test('fil d’actualité : invitation proposée, pas de message sans destinataire', async ({ page }) => {
    await page.goto('/coach/activity')
    const firstRun = page.getByTestId('coach-activity-first-run')
    await expect(firstRun).toContainText('Aucun client pour l’instant', { timeout: 30_000 })
    await expect(firstRun.getByRole('link', { name: 'Inviter un client' })).toHaveAttribute('href', '/coach/clients')
    await expect(page.getByTestId('coach-post-composer')).toHaveCount(0)
  })

  test('bilans de la semaine : invitation proposée', async ({ page }) => {
    await page.goto('/coach/reviews')
    await expect(page.getByText('Aucun client actif pour le moment.', { exact: false })).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByRole('link', { name: 'Inviter un client' })).toHaveAttribute('href', /\/coach\/clients/)
  })
})
