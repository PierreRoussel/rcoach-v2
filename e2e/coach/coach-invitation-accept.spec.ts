import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'

const account = readLocalCoachTestAccount()

test.describe('athlete coach invitation', () => {
  test.skip(!account, 'Pas de compte dans .local/test-account.md')

  test('shows a pending invitation on home and accepts it', async ({ page }) => {
    let accepted = false
    await page.route(/\/v1\/coach-invite-respond$/, async (route) => {
      const body = route.request().postDataJSON() as { action: string; clientId?: string }
      if (body.action === 'accept') {
        accepted = body.clientId === 'invite-1'
        await route.fulfill({ status: 200, json: { ok: true, status: 'active' } })
        return
      }
      await route.fulfill({
        status: 200,
        json: {
          invitations: accepted
            ? []
            : [{ id: 'invite-1', coachName: 'Coach E2E', createdAt: new Date().toISOString() }],
        },
      })
    })

    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/app')

    const banner = page.getByTestId('coach-invitations-banner')
    await expect(banner.getByText('Coach E2E')).toBeVisible()
    await banner.getByRole('button', { name: 'Accepter' }).click()
    await expect(page.getByText('Vous êtes maintenant suivi par Coach E2E.')).toBeVisible()
    expect(accepted).toBe(true)
  })
})
