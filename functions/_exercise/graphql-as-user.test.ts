import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { handleMcpJsonRpc } from '../_agent/mcp/jsonrpc.ts'
import { graphqlAsUser } from './hasura.ts'

const USER_ID = '11111111-1111-1111-1111-111111111111'

type Call = { headers: Record<string, string>; body: { query: string } }
let calls: Call[]

beforeEach(() => {
  calls = []
  vi.stubEnv('NHOST_SUBDOMAIN', 'test')
  vi.stubEnv('NHOST_REGION', 'eu-central-1')
  vi.stubEnv('NHOST_ADMIN_SECRET', 'admin-secret')
  vi.stubEnv('NHOST_JWT_SECRET', '')
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const call = {
      headers: init.headers as Record<string, string>,
      body: JSON.parse(String(init.body)) as Call['body'],
    }
    calls.push(call)
    return Response.json({
      data: { workouts: [], consume_rate_limit: [{ count: 1, window_start: new Date().toISOString() }] },
    })
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('graphqlAsUser', () => {
  it('impose toujours le rôle user et l’identifiant du compte', async () => {
    await graphqlAsUser('query { workouts { id } }', USER_ID)
    expect(calls[0].headers).toMatchObject({
      'x-hasura-role': 'user',
      'x-hasura-user-id': USER_ID,
    })
    expect(calls[0].headers).not.toHaveProperty('Authorization')
  })

  it.each(['', 'undefined', `${USER_ID}\nx`])('refuse un identifiant invalide (%j)', async (id) => {
    await expect(graphqlAsUser('query { workouts { id } }', id)).rejects.toThrow('invalide')
    expect(calls).toHaveLength(0)
  })
})

describe('MCP tools/call', () => {
  it('lit les séances en rôle user, sans NHOST_JWT_SECRET', async () => {
    const response = await handleMcpJsonRpc(
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_recent_workouts' } },
      { userId: USER_ID, tokenId: 'token', scopes: ['read:workouts'] },
    )
    expect(response).toMatchObject({ result: { structuredContent: { workouts: [] } } })
    const dataCall = calls.find((call) => call.body.query.includes('AgentRecentWorkouts'))
    expect(dataCall?.headers['x-hasura-role']).toBe('user')
  })
})
