import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  graphql: vi.fn(),
  quota: vi.fn(),
  send: vi.fn(),
  config: vi.fn(),
}))

vi.mock('../_billing/auth.ts', () => ({
  readBearerToken: () => 'token',
  readUserIdFromAccessToken: async () => 'me',
  readJsonBody: (body: unknown) => body,
}))
vi.mock('../_exercise/hasura.ts', () => ({ graphqlAdminRequest: mocks.graphql }))
vi.mock('../_agent/rate-limit.ts', () => ({
  consumePersistentRateLimit: mocks.quota,
  rateLimitKey: async (scope: string, subject: string) => `${scope}:${subject}`,
}))
vi.mock('../_coach/invite-email.ts', async (original) => ({
  ...(await original<typeof import('../_coach/invite-email')>()),
  readInviteEmailConfig: mocks.config,
  sendInviteEmail: mocks.send,
}))

import friendInvite from '../friend-invite/index'

const ID = '11111111-1111-4111-8111-111111111111'
const row = {
  requester_id: 'me',
  addressee_id: null as string | null,
  invited_email: 'ami@example.test' as string | null,
  status: 'pending',
  requester: { display_name: 'Camille' },
}

async function call(friendship: typeof row | null, body: unknown = { friendshipId: ID }) {
  mocks.graphql.mockImplementation(async (query: string) =>
    query.includes('FriendInviteRow')
      ? { friendships_by_pk: friendship }
      : { user: { email: 'inscrit@example.test' } },
  )
  const out = { status: 0, body: undefined as unknown }
  const res = {
    status(code: number) {
      out.status = code
      return res
    },
    json(value: unknown) {
      out.body = value
    },
    set: () => res,
    setHeader: () => res,
  }
  await friendInvite({ method: 'POST', headers: {}, body }, res)
  return out
}

describe('friend-invite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.quota.mockResolvedValue({ ok: true })
    mocks.config.mockReturnValue({ apiKey: 'k', from: 'f', appOrigin: 'https://rcoach.fr' })
    mocks.send.mockResolvedValue(undefined)
  })

  it('écrit à l’adresse invitée', async () => {
    expect((await call(row)).status).toBe(200)
    expect(mocks.send.mock.calls[0][1]).toMatchObject({
      to: 'ami@example.test',
      subject: 'Camille vous invite sur RCoach',
    })
  })

  it('écrit à l’adresse du compte quand la personne est déjà inscrite', async () => {
    await call({ ...row, addressee_id: 'other', invited_email: null })
    expect(mocks.send.mock.calls[0][1]).toMatchObject({
      to: 'inscrit@example.test',
      subject: 'Camille vous ajoute en ami sur RCoach',
    })
  })

  it.each([
    ['demande d’un autre', { ...row, requester_id: 'other' }, 404],
    ['demande absente', null, 404],
    ['demande déjà acceptée', { ...row, status: 'accepted' }, 409],
  ])('refuse : %s', async (_label, friendship, status) => {
    expect((await call(friendship)).status).toBe(status)
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('refuse un identifiant invalide', async () => {
    expect((await call(row, { friendshipId: 'x' })).status).toBe(400)
  })

  it('respecte les plafonds', async () => {
    mocks.quota.mockResolvedValue({ ok: false, retryAfterMs: 1 })
    expect((await call(row)).status).toBe(429)
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('signale un email non configuré ou refusé', async () => {
    mocks.send.mockRejectedValue(new Error('403'))
    expect((await call(row)).status).toBe(502)
    mocks.config.mockReturnValue(null)
    expect((await call(row)).body).toMatchObject({ code: 'email_not_configured' })
  })
})
