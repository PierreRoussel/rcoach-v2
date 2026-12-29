/**
 * POST /group-class-live — vidéo d'un cours en live. Seule fonction qui parle à Cloudflare.
 * Authentifié par le jeton du compte ou par le lien personnel d'un invité (`guest_token`).
 */
import { clientIpRateLimitKey } from '../_agent/client-ip.ts'
import { consumeRateLimit } from '../_agent/rate-limit.ts'
import { readBearerToken, readJsonBody, readUserIdFromAccessToken } from '../_billing/auth.ts'
import { createSfu, readSfuConfig } from '../_group-class/cloudflare.ts'
import { handleLive } from '../_group-class/live.ts'
import { liveMedia } from '../_group-class/sql.ts'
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

export default async function groupClassLive(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }
  const body = readJsonBody<Record<string, unknown>>(req.body)
  if (!body) {
    res.status(400).json({ error: 'invalid_input' })
    return
  }
  const token = readBearerToken(req.headers)
  const userId = token ? await readUserIdFromAccessToken(token) : null
  // Une session expirée ne doit pas passer pour « pas de réservation ».
  if (token && !userId) {
    res.status(401).json({ error: 'not_authenticated' })
    return
  }
  // Large : tout un groupe peut suivre depuis la même adresse.
  const key = userId ? `live:${userId}` : clientIpRateLimitKey('live', req.headers)
  if (key && !consumeRateLimit(key, { limit: userId ? 120 : 600 }).ok) {
    res.status(429).json({ error: 'rate_limited' })
    return
  }

  const config = readSfuConfig()
  const { status, body: answer } = await handleLive(
    {
      sfu: config ? createSfu(config) : null,
      media: liveMedia,
      log: (message, error) => console.error(`[group-class-live] ${message}`, error ?? ''),
    },
    userId,
    body,
  )
  res.status(status).json(answer)
}
