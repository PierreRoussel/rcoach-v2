/** POST /group-class-guest — cours en live sans compte. Nombre d'essais limité par adresse. */
import { clientIpRateLimitKey } from '../_agent/client-ip.ts'
import { consumePersistentRateLimit } from '../_agent/rate-limit.ts'
import { readJsonBody } from '../_billing/auth.ts'
import { handleGuest } from '../_group-class/guest.ts'
import { adminValue, GUEST } from '../_group-class/sql.ts'
import { handleFunctionCorsPreflight } from '../_shared/cors.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
  set?: (header: string, value: string) => FunctionResponse
  setHeader?: (header: string, value: string) => FunctionResponse
  send?: (body?: string) => void
  end?: () => void
}

export default async function groupClassGuest(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  try {
    const { status, body } = await handleGuest(
      {
        allow: async (scope, limit) => {
          const key = clientIpRateLimitKey(scope, req.headers)
          return !key || (await consumePersistentRateLimit(key, { limit, windowMs: 3_600_000 })).ok
        },
        guest: (action, input) => adminValue(GUEST, { action, input }),
      },
      readJsonBody<Record<string, unknown>>(req.body) ?? {},
    )
    res.status(status).json(body)
  } catch (error) {
    console.error('[group-class-guest]', error)
    res.status(500).json({ error: 'live_failed' })
  }
}
