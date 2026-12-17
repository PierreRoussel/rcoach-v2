import { expect, test, type Page } from '@playwright/test'

import {
  loginWithLocalAccount,
  readLocalTestAccount,
  userIdFromAuthorization,
} from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Mon cercle : retirer un ami et annuler une invitation passent par une
 * confirmation (requestConfirm). Amitiés simulées, rien n'est supprimé côté serveur.
 */
const account = readLocalTestAccount()

const FRIEND = {
  id: '77777777-7777-4777-8777-777777777777',
  display_name: 'Alex E2E',
  avatar_url: null,
  friend_code: 'RCOACH-ALEX01',
  is_premium: false,
}

async function mockFriendships(page: Page) {
  const deletes: string[] = []

  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as {
      query?: string
      variables?: { id?: string }
    } | null
    const query = body?.query ?? ''

    if (query.includes('DeleteFriendship')) {
      deletes.push(String(body?.variables?.id))
      await route.fulfill({
        json: { data: { delete_friendships_by_pk: { id: body?.variables?.id } } },
      })
      return
    }
    if (query.includes('ListMyFriendships')) {
      const me = userIdFromAuthorization(route.request().headers()['authorization']) ?? 'me'
      const self = { ...FRIEND, id: me, display_name: 'Moi' }
      const friendships = [
        {
          id: 'pending-1',
          requester_id: me,
          addressee_id: null,
          invited_email: 'ami.e2e@example.com',
          status: 'pending',
          created_at: new Date().toISOString(),
          requester: self,
          addressee: null,
        },
        {
          id: 'accepted-1',
          requester_id: me,
          addressee_id: FRIEND.id,
          invited_email: null,
          status: 'accepted',
          created_at: new Date().toISOString(),
          requester: self,
          addressee: FRIEND,
        },
      ].filter((row) => !deletes.includes(row.id))
      await route.fulfill({ json: { data: { friendships } } })
      return
    }
    await route.continue()
  })

  return deletes
}

test.describe('Mon cercle : suppressions confirmées', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip Mon cercle')
  test.use({ viewport: { width: 390, height: 844 } })

  test('retirer un ami : annuler puis confirmer', async ({ page }) => {
    const deletes = await mockFriendships(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends?tab=cercle')

    const remove = page.getByRole('button', { name: 'Retirer Alex E2E' })
    await expect(remove).toBeVisible({ timeout: 20_000 })
    await remove.click()

    const dialog = page.getByTestId('global-confirm-dialog')
    await expect(dialog).toContainText('Retirer Alex E2E ?')
    await dialog.getByRole('button', { name: 'Annuler', exact: true }).click()
    await expect(dialog).toBeHidden()
    expect(deletes).toHaveLength(0)

    await remove.click()
    await dialog.getByRole('button', { name: 'Retirer', exact: true }).click()
    await expect.poll(() => deletes).toEqual(['accepted-1'])
    await expect(page.getByText('Alex E2E a été retiré de vos amis.')).toBeVisible()
  })

  test('annuler une invitation en attente', async ({ page }) => {
    const deletes = await mockFriendships(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends?tab=cercle')

    const pending = page.getByTestId('pending-invitation')
    await expect(pending).toContainText('ami.e2e@example.com', { timeout: 20_000 })
    await pending.getByRole('button', { name: 'Annuler' }).click()

    const dialog = page.getByTestId('global-confirm-dialog')
    await expect(dialog).toContainText('Annuler l’invitation ?')
    await dialog.getByRole('button', { name: 'Annuler l’invitation' }).click()
    await expect.poll(() => deletes).toEqual(['pending-1'])
    await expect(pending).toHaveCount(0)
  })
})
