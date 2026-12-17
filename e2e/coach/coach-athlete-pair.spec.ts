import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, loginWithLocalCoachAccount, readLocalCoachPair } from '../helpers/auth'

/**
 * Parcours réel coach ↔ athlète (audit P0-08), sans mock réseau.
 * Prérequis : `node scripts/seed-e2e-coach.mjs` puis les 4 lignes de la paire
 * dans `.local/test-account.md` (voir e2e/README.md). Absent → skip.
 */
const pair = readLocalCoachPair()

test.describe('coach ↔ athlete real pair', () => {
  test.skip(!pair, 'Paire coach/athlète absente de .local/test-account.md')

  test('athlete sees and starts the coach session, coach sees the client file', async ({ browser }) => {
    const athleteContext = await browser.newContext()
    const athletePage = await athleteContext.newPage()
    await loginWithLocalAccount(athletePage, pair!.athlete)
    // P1-04 : la séance coach du jour est visible sur l'accueil.
    await athletePage.goto('/app')
    await expect(athletePage.getByText('E2E — Séance du jour').first()).toBeVisible({ timeout: 20_000 })
    await athletePage.goto('/app/sessions')
    await expect(athletePage.getByText('E2E — Programme coach')).toBeVisible({ timeout: 20_000 })
    // Séances coach : la ligne ouvre un aperçu lecture seule, « Démarrer » s'y trouve.
    await athletePage.getByTestId('coach-session-row').filter({ hasText: 'E2E — Séance du jour' }).first().click()
    const preview = athletePage.getByTestId('coach-session-preview')
    await expect(preview).toBeVisible()
    // « Démarrer » est dans le pied de la modale, hors du bloc d'aperçu.
    await athletePage.getByRole('dialog', { name: 'E2E — Séance du jour' }).getByRole('button', { name: 'Démarrer' }).click()
    await athletePage.waitForURL(/\/app\/workout\/active/, { timeout: 20_000 })
    await athleteContext.close()

    const coachContext = await browser.newContext()
    const coachPage = await coachContext.newPage()
    await loginWithLocalCoachAccount(coachPage, pair!.coach)
    await coachPage.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await coachPage.goto('/coach/clients')
    await coachPage.getByRole('link', { name: /Athlète E2E/ }).first().click()
    await expect(coachPage.getByTestId('coach-client-detail')).toBeVisible({ timeout: 20_000 })
    await coachContext.close()
  })
})
