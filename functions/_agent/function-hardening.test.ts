/** Limites de débit et messages d'erreur des functions publiques (aucun réseau). */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { limit, admin, user, enrich } = vi.hoisted(() => ({
  limit: vi.fn(),
  admin: vi.fn(),
  user: vi.fn(),
  enrich: vi.fn(),
}))
vi.mock('./rate-limit', () => ({ consumePersistentRateLimit: limit }))
vi.mock('./rate-limit.ts', () => ({ consumePersistentRateLimit: limit }))
vi.mock('../_billing/auth.ts', async (original) => ({
  ...(await original<object>()),
  readUserIdFromAccessToken: async () => 'u1',
}))
vi.mock('../_exercise/hasura.ts', async (original) => ({
  ...(await original<object>()),
  graphqlAdminRequest: admin,
  graphqlUserRequest: user,
  updateExerciseContent: vi.fn(),
}))
vi.mock('../_exercise/enrich.ts', () => ({ enrichExerciseContent: enrich }))

import adminKpi from '../admin-kpi/index'
import agentGateway from '../agent-gateway/index'
import agentOauth from '../agent-oauth/index'
import enrichExercise from '../enrich-exercise-content'
import openFoodFacts from '../open-food-facts'
import sessionImport from '../session-import/index'
import { BoundsError, toBusinessError } from './bounds'

const INTERNAL = 'relation "secret_table" does not exist'
const CLIENT = { 'x-forwarded-for': '81.2.69.142' }

function call(handler: (req: never, res: never) => unknown, req: Record<string, unknown>) {
  const out = { status: 0, body: undefined as unknown }
  const res: Record<string, unknown> = {}
  res.status = (code: number) => ((out.status = code), res)
  res.json = (body: unknown) => void (out.body = body)
  res.send = res.json
  res.set = () => res
  res.setHeader = () => res
  return Promise.resolve(
    handler({ query: {}, method: 'POST', ...req } as never, res as never),
  ).then(() => out)
}

const auth = { authorization: 'Bearer jeton' }

beforeEach(() => {
  vi.restoreAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  limit.mockReset().mockResolvedValue({ ok: true })
  admin.mockReset().mockRejectedValue(new Error(INTERNAL))
  user.mockReset().mockResolvedValue({ profiles_by_pk: { role: 'admin' } })
  enrich.mockReset().mockRejectedValue(new Error(INTERNAL))
})

describe('limites de débit', () => {
  const off = { method: 'GET', query: { path: '/search?q=riz' } }

  it('open-food-facts : 429 au-delà du plafond, sans appel externe', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    limit.mockResolvedValue({ ok: false, retryAfterMs: 1 })
    expect((await call(openFoodFacts, { ...off, headers: CLIENT })).status).toBe(429)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('open-food-facts : sans adresse exploitable, aucun compteur commun', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{}', { status: 200 }))
    limit.mockResolvedValue({ ok: false, retryAfterMs: 1 })
    expect((await call(openFoodFacts, { ...off, headers: {} })).status).toBe(200)
    expect(limit).not.toHaveBeenCalled()
  })

  it.each([
    ['admin-kpi', adminKpi, { action: 'recent_lists' }],
    ['create_pat', agentGateway, { action: 'create_pat' }],
    ['create_auth_code', agentOauth, { action: 'create_auth_code' }],
  ] as const)('%s : limité par compte', async (_name, handler, body) => {
    limit.mockResolvedValue({ ok: false, retryAfterMs: 1 })
    expect((await call(handler, { headers: auth, body })).status).toBe(429)
    expect(limit.mock.calls[0]?.[0]).toMatch(/:u1$/)
    expect(admin).not.toHaveBeenCalled()
  })

  it('agent-oauth : échange de jeton limité par adresse', async () => {
    limit.mockResolvedValue({ ok: false, retryAfterMs: 1 })
    const out = await call(agentOauth, { headers: CLIENT, body: { grant_type: 'authorization_code' } })
    expect(out.status).toBe(429)
    expect(limit.mock.calls[0]?.[0]).toMatch(/^agent-oauth:ip:/)
  })
})

describe('erreurs internes', () => {
  it.each([
    ['admin-kpi', adminKpi, { action: 'recent_lists' }],
    ['agent-gateway', agentGateway, { action: 'create_pat' }],
    ['agent-oauth', agentOauth, { grant_type: 'authorization_code', code: 'x' }],
    ['session-import', sessionImport, { source: 'text', text: 'Squat 3x8 60 kg' }],
    ['enrich-exercise-content', enrichExercise, { exerciseId: 'e1' }],
  ] as const)('%s : message fixe, détail dans les journaux', async (_name, handler, body) => {
    const out = await call(handler, { headers: auth, body })
    expect(out.status).toBe(500)
    expect(JSON.stringify(out.body)).not.toContain('secret_table')
    expect(vi.mocked(console.error).mock.calls.flat().join(' ')).toContain('secret_table')
  })

  it('garde les refus métier lisibles', async () => {
    user.mockResolvedValue({ profiles_by_pk: { role: 'athlete' } })
    const out = await call(adminKpi, { headers: auth, body: { action: 'recent_lists' } })
    expect(out).toEqual({ status: 403, body: { error: 'Accès admin requis (profiles.role = admin).' } })

    const cap = toBusinessError(new Error('free_template_cap_reached'))
    expect(cap).toBeInstanceOf(BoundsError)
    expect((cap as Error).message).toContain('forfait gratuit')
    const internal = new Error(INTERNAL)
    expect(toBusinessError(internal)).toBe(internal)
  })
})
