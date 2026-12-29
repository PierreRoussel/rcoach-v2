import { expect, test, type Page } from '@playwright/test'

import {
  loginWithLocalAccount,
  readLocalTestAccount,
  userIdFromAuthorization,
} from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Inviter un ami par email : la demande est enregistrée puis `friend-invite` envoie l'email.
 * Amitiés et envoi simulés : aucune ligne créée, aucun email réel.
 */
const account = readLocalTestAccount()
const EMAIL = 'ami.e2e@example.test'
const PENDING_ID = '88888888-8888-4888-8888-888888888888'

async function mockInvitations(page: Page, reply: { status: number; json: unknown }) {
  const calls = { inserts: [] as unknown[], emails: [] as unknown[] }

  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as {
      query?: string
      variables?: { object?: unknown }
    } | null
    const query = body?.query ?? ''
    const me = userIdFromAuthorization(route.request().headers()['authorization']) ?? 'me'
    const row = {
      id: PENDING_ID,
      requester_id: me,
      addressee_id: null,
      invited_email: EMAIL,
      status: 'pending',
      created_at: new Date().toISOString(),
    }

    if (query.includes('FindFriendProfile')) {
      await route.fulfill({ json: { data: { find_friend_profile: { value: {} } } } })
    } else if (query.includes('InsertFriendship')) {
      calls.inserts.push(body?.variables?.object)
      await route.fulfill({ json: { data: { insert_friendships_one: row } } })
    } else if (query.includes('ListMyFriendships')) {
      const friendships = calls.inserts.length > 0 ? [{ ...row, requester: null, addressee: null }] : []
      await route.fulfill({ json: { data: { friendships } } })
    } else {
      await route.fallback()
    }
  })
  await page.route(/\/v1\/friend-invite$/, async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fallback()
      return
    }
    calls.emails.push(route.request().postDataJSON())
    await route.fulfill(reply)
  })

  return calls
}

async function invite(page: Page) {
  await page.getByLabel('Email de votre ami').fill(EMAIL)
  await page.getByRole('button', { name: 'Envoyer l’invitation' }).click()
}

test.describe('Inviter un ami par email', () => {
  test.skip(!account, 'Pas de compte de test')

  test('envoie l’email, puis le relance sans créer de doublon', async ({ page }) => {
    const calls = await mockInvitations(page, { status: 200, json: { ok: true } })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends?tab=cercle')

    await invite(page)
    await expect(page.getByText(`Email d’invitation envoyé à ${EMAIL}.`)).toBeVisible()
    expect(calls.inserts).toEqual([{ invited_email: EMAIL, status: 'pending' }])
    expect(calls.emails).toEqual([{ friendshipId: PENDING_ID }])

    const pending = page.getByTestId('pending-invitation')
    await expect(pending).toContainText(EMAIL)
    await pending.getByRole('button', { name: 'Renvoyer l’email' }).click()
    await expect.poll(() => calls.emails).toHaveLength(2)

    await invite(page)
    await expect.poll(() => calls.emails).toHaveLength(3)
    expect(calls.inserts).toHaveLength(1)
  })

  test('ne prétend pas avoir envoyé un email qui n’est pas parti', async ({ page }) => {
    await mockInvitations(page, { status: 503, json: { error: 'x', code: 'email_not_configured' } })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/friends?tab=cercle')

    await invite(page)
    await expect(page.getByText(/Demande enregistrée\. L’email n’a pas pu partir\./)).toBeVisible()
    await expect(page.getByText(/Email d’invitation envoyé/)).toHaveCount(0)
    await expect(page.getByTestId('pending-invitation')).toContainText(EMAIL)
  })
})
