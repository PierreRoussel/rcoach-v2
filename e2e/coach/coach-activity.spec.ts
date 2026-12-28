import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { LEA_ID, LEA_WORKOUT_ID, mockCoachPortfolio } from '../helpers/coach-activity-portfolio'

const coachAccount = readLocalCoachTestAccount()

/** Fil d'actualité du coach : séances faites et ratées, pastille, accès à la séance et à la fiche. */
test.describe('fil d’actualité du coach', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('annonce les séances faites et ratées, filtre, ouvre et marque comme lu', async ({ page }) => {
    const state = await mockCoachPortfolio(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')

    // Aperçu sur le tableau de bord, pastille sur l'accès au fil.
    const card = page.getByTestId('coach-activity-card')
    await expect(card).toContainText('Léa Martin a raté sa séance d’hier', { timeout: 30_000 })
    const badge = page
      .getByTestId('coach-activity-bell')
      .or(page.getByTestId('coach-activity-count'))
      .filter({ visible: true })
    await expect(badge).toContainText('2')
    await card.getByRole('link', { name: 'Voir tout' }).click()

    await expect(page).toHaveURL(/\/coach\/activity$/)
    await expect(page).toHaveTitle('Fil d’actualité · Espace coach — RCoach')
    const feed = page.getByTestId('coach-activity')
    const entries = feed.getByTestId('coach-activity-entry')
    await expect(entries).toHaveCount(2)
    await expect(entries.nth(0)).toContainText('Léa Martin a raté sa séance d’hier')
    await expect(entries.nth(0)).toContainText('Jambes E2E')
    await expect(entries.nth(1)).toContainText(/Léa Martin a fait sa séance de \S+di|dimanche/)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)

    await feed.getByRole('button', { name: 'Séances ratées' }).click()
    await expect(entries).toHaveCount(1)
    await feed.getByRole('button', { name: 'Séances faites' }).click()
    await expect(entries).toHaveCount(1)
    await expect(entries.getByRole('link')).toHaveAttribute(
      'href',
      `/coach/clients/${LEA_ID}/workouts/${LEA_WORKOUT_ID}`,
    )
    await entries.getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`/coach/clients/${LEA_ID}/workouts/${LEA_WORKOUT_ID}$`))
    await expect.poll(() => state.readIds.length).toBe(1)
  })

  test('« Tout marquer comme lu » vide la pastille, même après rechargement', async ({ page }) => {
    const state = await mockCoachPortfolio(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/activity')

    const feed = page.getByTestId('coach-activity')
    await expect(feed.getByText('Nouveau')).toHaveCount(2, { timeout: 30_000 })
    await feed.getByRole('button', { name: 'Tout marquer comme lu' }).click()
    await expect(feed.getByText('Nouveau')).toHaveCount(0)
    await expect(feed.getByRole('button', { name: 'Tout marquer comme lu' })).toHaveCount(0)
    expect(state.readAll).toBe(true)

    await page.reload()
    await expect(feed.getByTestId('coach-activity-entry')).toHaveCount(2, { timeout: 30_000 })
    await expect(feed.getByText('Nouveau')).toHaveCount(0)
    await expect(page.getByTestId('coach-activity-count')).toHaveCount(0)
  })
})
