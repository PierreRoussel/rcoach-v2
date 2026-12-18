import { test, expect } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'

const account = readLocalCoachTestAccount()

test.describe('athlete profile coach card', () => {
  test.skip(!account, 'Pas de compte dans .local/test-account.md')

  test('shows the linked coach and lets the athlete leave', async ({ page }) => {
    let left = false
    await page.route(/\/v1\/coach-invite-respond$/, async (route) => {
      const body = route.request().postDataJSON() as { action: string; clientId?: string }
      if (body.action === 'leave') {
        left = body.clientId === 'link-1'
        await route.fulfill({ status: 200, json: { ok: true, status: 'archived' } })
        return
      }
      if (body.action === 'coaches') {
        await route.fulfill({
          status: 200,
          json: {
            coaches: left
              ? []
              : [
                  {
                    id: 'link-1',
                    coachName: 'Coach E2E',
                    avatarUrl: null,
                    since: '2026-12-01T10:00:00Z',
                    identity: {
                      firstName: 'Ana',
                      lastName: 'E2E',
                      birthDate: null,
                      phone: null,
                      contactEmail: null,
                    },
                  },
                ],
          },
        })
        return
      }
      await route.fulfill({ status: 200, json: { invitations: [] } })
    })

    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/app/friends?tab=cercle')

    const card = page.getByTestId('my-coach-card')
    await expect(card.getByText('Coach E2E')).toBeVisible()
    // Sans photo, l'avatar du coach affiche ses initiales (UserAvatar).
    await expect(card.locator('[data-slot="avatar-fallback"]')).toHaveText('CE')
    // Accès RGPD : identité détenue par le coach, lue via coach-invite-respond.
    await expect(card.getByTestId('my-coach-held-identity')).toContainText('Nom : Ana E2E')
    await card.getByRole('button', { name: 'Quitter' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Quitter' }).click()
    await expect(card).toHaveCount(0)
    expect(left).toBe(true)
  })
})
