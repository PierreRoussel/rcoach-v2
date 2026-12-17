import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { forceCoachClientSharing } from '../helpers/coach-sharing'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach : dashboard et fiche client', () => {
  test('route protégée : redirige vers la landing coach', async ({ page }) => {
    await page.goto('/coach/clients/00000000-0000-0000-0000-000000000000')
    await expect(page).toHaveURL(/\/pour-les-coachs/)
  })

  test('le dashboard liste les clients et ouvre la fiche détaillée', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    // Opt-in athlète : on simule un partage complet pour afficher les tuiles santé.
    await forceCoachClientSharing(page, { share_body_metrics: true, share_nutrition: true })
    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')
    await dismissAccountDialogs(page)

    await expect(page.getByRole('heading', { name: 'Mes clients' })).toBeVisible()
    // La ligne « Moi-même » (profil sportif du coach) n'est pas une fiche client.
    const row = page.getByTestId('coach-portfolio-row').filter({ hasNotText: 'Moi-même' }).first()
    test.skip((await row.count()) === 0, 'Aucun client actif sur le compte coach')
    await row.click()

    await expect(page).toHaveURL(/\/coach\/clients\/[^/]+$/)
    await expect(page.getByText('Fiche client')).toBeVisible()
    for (const tile of ['risk', 'adherence', 'calendar', 'weekly', 'diet', 'habits']) {
      await expect(page.getByTestId(`client-tile-${tile}`)).toBeVisible()
    }

    // Audit P1-02 / P1-03 : actions et prescriptions depuis la fiche.
    const actions = page.getByTestId('coach-client-actions')
    await expect(actions.getByRole('link', { name: 'Assigner un programme' })).toBeVisible()
    await expect(actions.getByRole('button', { name: 'Nouvelle prescription' })).toBeVisible()
    await expect(actions.getByRole('button', { name: 'Archiver' })).toBeVisible()
    await expect(page.getByTestId('client-prescriptions')).toBeVisible()
    await actions.getByRole('link', { name: 'Assigner un programme' }).click()
    await expect(page).toHaveURL(/\/coach\/programs\/new\?athlete=/)
    // Le constructeur de programme s'ouvre au-dessus de la fiche : on y revient.
    await page.goBack()
    await expect(page).toHaveURL(/\/coach\/clients\/[^/]+$/)
    // Diète & poids : modale avec période et vue combinée, estimation du maintien.
    await expect(page.getByTestId('client-tile-maintenance')).toBeVisible()
    await page.getByTestId('client-tile-diet').click()
    const dialog = page.getByTestId('body-metrics-dialog')
    await expect(dialog).toBeVisible()
    for (const range of ['Semaine', 'Mois', 'Année']) {
      await dialog.getByRole('button', { name: range }).click()
      await expect(dialog.getByRole('button', { name: range })).toHaveAttribute('aria-pressed', 'true')
    }
    await dialog.getByRole('button', { name: 'Diète × poids' }).click()
    await expect(dialog.getByRole('heading', { name: 'Diète × poids' })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByTestId('client-tile-weight').click()
    await expect(dialog.getByRole('heading', { name: 'Poids' })).toBeVisible()
  })
})
