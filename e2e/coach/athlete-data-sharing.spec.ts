import { test, expect } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { forceCoachClientSharing } from '../helpers/coach-sharing'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

/**
 * Spec coach-athlete-consent — opt-in des données de santé (désactivé par défaut) :
 * l'athlète active le partage coach par coach ; sans partage, la fiche coach
 * affiche « Non partagé par l'athlète » à la place du poids, de la diète et du maintien.
 */
const account = readLocalCoachTestAccount()

test.describe('partage des données de santé avec le coach', () => {
  test.skip(!account, 'Pas de compte coach dans .local/test-account.md')

  test("l'athlète active et coupe le partage depuis son profil", async ({ page }) => {
    const calls: Array<{ clientId?: string; sharing?: Record<string, boolean> }> = []
    let sharing = { bodyMetrics: false, nutrition: false }
    await page.route(/\/v1\/coach-invite-respond$/, async (route) => {
      const body = route.request().postDataJSON() as {
        action: string
        clientId?: string
        sharing?: Record<string, boolean>
      }
      if (body.action === 'sharing') {
        calls.push({ clientId: body.clientId, sharing: body.sharing })
        sharing = { ...sharing, ...body.sharing }
        await route.fulfill({ status: 200, json: { ok: true, sharing } })
        return
      }
      if (body.action === 'coaches') {
        await route.fulfill({
          status: 200,
          json: {
            coaches: [
              { id: 'link-1', coachName: 'Coach E2E', avatarUrl: null, since: '2026-12-01T10:00:00Z', sharing },
            ],
          },
        })
        return
      }
      await route.fulfill({ status: 200, json: { invitations: [] } })
    })

    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/app/profile')

    const panel = page.getByTestId('my-coach-sharing')
    const body = panel.getByTestId('my-coach-sharing-bodyMetrics')
    const nutrition = panel.getByTestId('my-coach-sharing-nutrition')
    await expect(body).toHaveAttribute('aria-checked', 'false')
    await expect(nutrition).toHaveAttribute('aria-checked', 'false')

    await body.click()
    await expect(body).toHaveAttribute('aria-checked', 'true')
    await nutrition.click()
    await expect(nutrition).toHaveAttribute('aria-checked', 'true')
    await body.click()
    await expect(body).toHaveAttribute('aria-checked', 'false')

    expect(calls).toEqual([
      { clientId: 'link-1', sharing: { bodyMetrics: true } },
      { clientId: 'link-1', sharing: { nutrition: true } },
      { clientId: 'link-1', sharing: { bodyMetrics: false } },
    ])
  })

  test('sans partage, la fiche coach masque poids, diète et maintien', async ({ page }) => {
    const activeAthleteIds = await forceCoachClientSharing(page, {
      share_body_metrics: false,
      share_nutrition: false,
    })
    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')
    await dismissAccountDialogs(page)

    await expect(page.getByRole('heading', { name: 'Clients' })).toBeVisible()
    await expect(page.getByTestId('coach-client-row').first()).toBeVisible()
    test.skip(activeAthleteIds.length === 0, 'Aucun client actif sur le compte coach')
    await expect(page.getByTestId('coach-client-sharing').first()).toHaveText('Santé non partagée')

    await page.goto(`/coach/clients/${activeAthleteIds[0]}`)
    await expect(page.getByTestId('client-tile-adherence')).toBeVisible()
    for (const tile of ['diet', 'weight', 'maintenance']) {
      await expect(page.getByTestId(`client-tile-${tile}-not-shared`)).toContainText('Non partagé par l’athlète')
      await expect(page.getByTestId(`client-tile-${tile}`)).toHaveCount(0)
    }
  })
})
