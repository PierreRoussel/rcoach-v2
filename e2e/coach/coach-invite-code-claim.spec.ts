import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'

const account = readLocalCoachTestAccount()

/**
 * P2-02 — invitation reçue sur une autre adresse : l'athlète saisit le code,
 * la demande part au coach (réponse serveur simulée : aucune relation créée ici).
 */
test.describe('rejoindre un coach avec un code', () => {
  test.skip(!account, 'Pas de compte dans .local/test-account.md')

  test('le code est normalisé puis la demande est envoyée', async ({ page }) => {
    let claimedCode: string | null = null
    await page.route(/\/v1\/coach-invite-respond$/, async (route) => {
      const body = route.request().postDataJSON() as { action: string; code?: string }
      if (body.action === 'claim') {
        claimedCode = body.code ?? null
        await route.fulfill({ status: 200, json: { ok: true, status: 'claimed', coachName: 'Coach E2E' } })
        return
      }
      if (body.action === 'coaches') {
        await route.fulfill({ status: 200, json: { coaches: [] } })
        return
      }
      await route.fulfill({ status: 200, json: { invitations: [] } })
    })

    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/app/friends?tab=cercle')

    const card = page.getByTestId('claim-coach-invite-card')
    const submit = card.getByRole('button', { name: 'Envoyer' })
    await card.getByLabel('Code d’invitation').fill('0a1b2')
    await expect(submit).toBeDisabled()
    await card.getByLabel('Code d’invitation').fill('0a1b2-c3d4e')
    await submit.click()
    await expect(card).toContainText('Demande envoyée à Coach E2E')
    expect(claimedCode).toBe('0A1B2C3D4E')
  })
})
