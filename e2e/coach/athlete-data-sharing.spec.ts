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

  test("l'athlète active et coupe le partage depuis Mon cercle", async ({ page }) => {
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
    await page.goto('/app/friends?tab=cercle')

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

  test('le cockpit prévient le coach et la fiche permet de demander le partage', async ({ page }) => {
    const activeAthleteIds = await forceCoachClientSharing(page, {
      share_body_metrics: false,
      share_nutrition: false,
    })
    const requests: Array<{ action: string; clientId?: string }> = []
    await page.route(/\/v1\/coach-invite-respond$/, async (route) => {
      const body = route.request().postDataJSON() as { action: string; clientId?: string }
      if (body.action === 'request-sharing') {
        requests.push(body)
        await route.fulfill({
          status: 200,
          json: { ok: true, requestedAt: new Date().toISOString(), emailed: true },
        })
        return
      }
      await route.fallback()
    })
    await prepareStablePage(page)
    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('rcoach:coach-sharing-notice:')) localStorage.removeItem(key)
      }
    })
    await page.goto('/coach')
    await dismissAccountDialogs(page)

    const notice = page.getByTestId('coach-sharing-notice')
    test.skip(
      !(await notice.isVisible({ timeout: 15_000 }).catch(() => false)),
      'Aucun client actif sur le compte coach',
    )
    await expect(notice.getByTestId('coach-sharing-notice-count')).toContainText('0 client sur')
    if ((page.viewportSize()?.width ?? 1280) < 640) {
      // Mobile : le bouton passe sous le texte (pas de colonne de texte écrasée) et la
      // croix garde une cible tactile de 44 px.
      const text = await notice.getByText('Poids, mensurations et nutrition').boundingBox()
      const link = await notice.getByRole('link', { name: 'Voir les clients' }).boundingBox()
      expect(link!.y).toBeGreaterThan(text!.y + text!.height)
      expect(text!.width).toBeGreaterThan(200)
      const close = await notice.getByRole('button', { name: 'Masquer' }).boundingBox()
      expect(close!.height).toBeGreaterThanOrEqual(44)
    }
    await notice.getByRole('button', { name: 'Masquer' }).click()
    await expect(notice).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Tableau de bord', exact: true })).toBeVisible()
    await expect(page.getByTestId('coach-sharing-notice')).toHaveCount(0)

    await page.goto(`/coach/clients/${activeAthleteIds[0]}`)
    const card = page.getByTestId('client-sharing-request')
    await expect(card).toContainText('Non partagé par l’athlète : poids, mensurations et nutrition')
    await expect(card).toContainText('Social › Mon cercle › Mon coach')
    await expect(page.getByTestId('client-tile-weight-not-shared')).toContainText('Social › Mon cercle › Mon coach')
    await card.getByTestId('client-sharing-request-button').click()
    await expect(card).toContainText('par email et dans l’app')
    expect(requests).toHaveLength(1)
    expect(requests[0]!.action).toBe('request-sharing')
  })

  test('une demande récente bloque la relance pendant 7 jours', async ({ page }) => {
    const activeAthleteIds = await forceCoachClientSharing(page, {
      share_body_metrics: true,
      share_nutrition: false,
      sharing_requested_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    })
    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')
    await expect(page.getByTestId('coach-client-row').first()).toBeVisible()
    test.skip(activeAthleteIds.length === 0, 'Aucun client actif sur le compte coach')

    await page.goto(`/coach/clients/${activeAthleteIds[0]}`)
    const card = page.getByTestId('client-sharing-request')
    await expect(card).toContainText('Non partagé par l’athlète : nutrition')
    await expect(card).toContainText('relance possible le')
    await expect(card.getByTestId('client-sharing-request-button')).toBeDisabled()
    await expect(page.getByTestId('client-tile-weight')).toBeVisible()
  })

  test("l'athlète voit la demande et peut la remettre à plus tard", async ({ page }) => {
    let requestedAt: string | null = '2026-12-16T10:00:00Z'
    const dismissed: string[] = []
    await page.route(/\/v1\/coach-invite-respond$/, async (route) => {
      const body = route.request().postDataJSON() as { action: string; clientId?: string }
      if (body.action === 'dismiss-sharing-request') {
        dismissed.push(body.clientId ?? '')
        requestedAt = null
        await route.fulfill({ status: 200, json: { ok: true } })
        return
      }
      if (body.action === 'coaches') {
        await route.fulfill({
          status: 200,
          json: {
            coaches: [
              {
                id: 'link-1',
                coachName: 'Coach E2E',
                avatarUrl: null,
                since: '2026-12-01T10:00:00Z',
                sharing: { bodyMetrics: false, nutrition: false },
                sharingRequestedAt: requestedAt,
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
    await expect(page.getByTestId('my-coach-sharing-requested')).toContainText('Coach E2E vous demande')

    await page.goto('/app')
    await dismissAccountDialogs(page)
    const banner = page.getByTestId('coach-sharing-request-banner')
    await expect(banner).toContainText('Coach E2E')
    await expect(banner.getByRole('link', { name: 'Choisir' })).toHaveAttribute(
      'href',
      '/app/friends?tab=cercle#coach-sharing-link-1',
    )
    await banner.getByRole('button', { name: 'Pas maintenant' }).click()
    await expect(banner).toHaveCount(0)
    expect(dismissed).toEqual(['link-1'])
  })
})
