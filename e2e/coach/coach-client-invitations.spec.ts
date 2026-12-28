import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { mockCoachPortfolio } from '../helpers/coach-portfolio'

const coachAccount = readLocalCoachTestAccount()

test.describe('coach client invitations', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('blocks duplicate invitations, offers resend, cancels and hides archived', async ({
    page,
  }) => {
    // L'invitation n'existe qu'en mémoire.
    const mutations = await mockCoachPortfolio(page)
    // Never hit the real email provider from e2e.
    await page.route(/\/v1\/coach-invite$/, (route) =>
      route.fulfill({ status: 200, json: { ok: true, sentAt: new Date().toISOString() } }),
    )

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')

    const email = `e2e-invite-${Date.now()}@example.test`
    const input = page.getByLabel('Email')
    await input.fill(email)
    await page.getByRole('button', { name: 'Inviter', exact: true }).click()
    await expect(page.getByText(`Invitation envoyée à ${email}.`)).toBeVisible()

    await input.fill(email.toUpperCase())
    await expect(page.getByTestId('invite-duplicate')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Inviter', exact: true })).toBeDisabled()
    await expect(
      page.getByTestId('invite-duplicate').getByRole('button', { name: "Renvoyer l'invitation" }),
    ).toBeVisible()
    await input.fill('')

    const row = page.getByTestId('coach-client-row').filter({ hasText: email })
    await row.getByRole('button', { name: "Annuler l'invitation" }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: "Annuler l'invitation" }).click()
    await expect(row).toHaveCount(0)
    const writes = mutations.filter((m) => /CoachClient/.test(m.name))
    expect(writes[0]).toMatchObject({
      name: 'InsertCoachClient',
      variables: { object: { invited_email: email, status: 'pending' } },
    })
    expect(writes.slice(1).map((m) => m.name)).toEqual(['DeleteCoachClient'])

    await page.getByLabel('Afficher les archivés').click()
    await expect(page.getByLabel('Afficher les archivés')).toBeChecked()
  })
})
