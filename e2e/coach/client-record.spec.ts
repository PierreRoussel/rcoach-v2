import { test, expect } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { mockCoachPortfolio, PORTFOLIO_CLIENT } from '../helpers/coach-portfolio'

const coachAccount = readLocalCoachTestAccount()

test.describe('fiche client : identité et facturation', () => {
  test('le coach complète l’identité et suit une échéance', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    // Client simulé : ni la fiche ni la facturation ne sont écrites en base.
    const mutations = await mockCoachPortfolio(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')
    // La ligne « Moi-même » (profil sportif du coach) n'a ni identité ni facturation.
    const firstClient = page.getByTestId('coach-portfolio-row').filter({ hasText: PORTFOLIO_CLIENT.name })
    await firstClient.click()

    const identity = page.getByTestId('client-tile-identity')
    await expect(identity).toBeVisible()
    await identity.getByRole('button', { name: /Modifier/ }).click()
    await page.getByLabel('Téléphone').fill('06 12 34 56 78')
    await page.getByLabel('Date de naissance').fill('1990-05-12')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(identity).toContainText('06 12 34 56 78')

    const billing = page.getByTestId('client-tile-billing')
    const label = `E2E séance ${Date.now()}`
    await billing.getByRole('button', { name: 'Ajouter' }).click()
    await page.getByLabel('Montant (€)').fill('45')
    await page.getByLabel('Libellé').fill(label)
    await page.getByRole('dialog').getByRole('button', { name: 'Ajouter' }).click()

    const row = billing.getByRole('listitem').filter({ hasText: label })
    await expect(row).toContainText('À venir')
    await row.getByRole('button', { name: 'Marquer payé' }).click()
    await expect(row).toContainText('Payé')

    page.once('dialog', (d) => void d.accept())
    await row.getByRole('button', { name: `Supprimer ${label}` }).click()
    await expect(row).toHaveCount(0)

    const [identityUpdate, insert, paid, removed] = mutations.filter((m) => /CoachClient(Identity|Charge)$/.test(m.name))
    expect(identityUpdate).toMatchObject({
      name: 'UpdateCoachClientIdentity',
      variables: { id: PORTFOLIO_CLIENT.relationId, set: { phone: '06 12 34 56 78', birth_date: '1990-05-12' } },
    })
    expect(insert).toMatchObject({
      name: 'InsertCoachClientCharge',
      variables: { object: { coach_client_id: PORTFOLIO_CLIENT.relationId, label, amount_cents: 4500, paid_at: null } },
    })
    expect(paid).toMatchObject({
      name: 'UpdateCoachClientCharge',
      variables: { set: { paid_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } },
    })
    expect(removed?.name).toBe('DeleteCoachClientCharge')
  })
})
