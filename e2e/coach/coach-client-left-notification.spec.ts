import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()
const ATHLETE_ID = '00000000-0000-4000-8000-0000000a7e01'
const EMAIL = 'ancien.client@exemple.fr'

/** Sujet du JWT : la liste ne garde que les relations du coach connecté. */
function coachIdFromRequest(authorization: string | undefined): string | undefined {
  const token = (authorization ?? '').replace(/^Bearer /, '')
  return (
    JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8') || '{}') as {
      sub?: string
    }
  ).sub
}

/**
 * Ancien client (relation archivée) avec une notification « A quitté le suivi » non lue.
 * Renvoie un compteur des appels « marquer comme lu ».
 */
async function mockLeftClient(page: Page) {
  const state = { markReadCalls: 0 }
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    const coachId = coachIdFromRequest(route.request().headers().authorization)
    const now = new Date().toISOString()
    if (body.includes('ListMyCoachClients')) {
      await route.fulfill({
        json: {
          data: {
            coach_clients: [
              {
                id: '00000000-0000-4000-8000-0000000a7e02',
                coach_id: coachId,
                athlete_id: ATHLETE_ID,
                invited_email: EMAIL,
                status: 'archived',
                created_at: now,
                archived_at: now,
                last_invited_at: now,
                invite_count: 1,
                first_name: null,
                last_name: null,
                birth_date: null,
                phone: null,
                contact_email: null,
                invite_code: null,
                claimed_email: null,
                claimed_at: null,
                share_body_metrics: false,
                share_nutrition: false,
                sharing_requested_at: null,
                // Profil d'un ancien athlète masqué par Hasura.
                athlete: null,
              },
            ],
          },
        },
      })
      return
    }
    if (body.includes('ListMyCoachEvents')) {
      await route.fulfill({
        json: {
          data: {
            coach_events:
              state.markReadCalls > 0
                ? []
                : [
                    {
                      id: '00000000-0000-4000-8000-0000000a7e03',
                      coach_id: coachId,
                      athlete_id: ATHLETE_ID,
                      kind: 'relation_ended',
                      workout_id: null,
                      created_at: now,
                      read_at: null,
                    },
                  ],
          },
        },
      })
      return
    }
    if (body.includes('MarkCoachEventsRead')) {
      state.markReadCalls += 1
      await route.fulfill({ json: { data: { update_coach_events: { affected_rows: 1 } } } })
      return
    }
    await route.fallback()
  })
  return state
}

/** Bug backlog : la notification « A quitté le suivi » s'ouvre et se marque comme lue. */
test.describe('coach — client parti du suivi', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('la notification reste visible puis se marque comme lue depuis la liste', async ({ page }) => {
    const state = await mockLeftClient(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')

    // Archivé, mais visible tant que la notification n'est pas lue.
    const row = page.getByTestId('coach-client-row').filter({ hasText: EMAIL })
    await expect(row).toHaveCount(1, { timeout: 30_000 })
    const badge = row.getByRole('button', { name: 'A quitté le suivi : marquer comme lu' })
    await expect(badge).toBeVisible()
    await badge.click()

    await expect(page.getByText(`Notification de ${EMAIL} marquée comme lue.`)).toBeVisible()
    expect(state.markReadCalls).toBe(1)
    // Lue : la ligne archivée retourne dans « Afficher les archivés ».
    await expect(row).toHaveCount(0)
  })

  test('la fiche d’un ancien client explique la situation et marque la notification lue', async ({
    page,
  }) => {
    const state = await mockLeftClient(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto(`/coach/clients/${ATHLETE_ID}`)

    const deadEnd = page.getByTestId('coach-dead-end')
    await expect(deadEnd).toBeVisible({ timeout: 30_000 })
    await expect(deadEnd).toContainText('Ce client ne fait plus partie de vos athlètes')
    await expect.poll(() => state.markReadCalls).toBeGreaterThan(0)
    await deadEnd.getByRole('link', { name: 'Voir mes clients' }).click()
    await expect(page).toHaveURL(/\/coach\/clients$/)
  })
})
