import { consumeRateLimit } from '../_agent/rate-limit.ts'
import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import { parseFunnelEvent, readClientAddress } from '../_funnel/handler.ts'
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

/** Compteur anonyme de l'entonnoir d'arrivée : appelé avant toute connexion, donc sans jeton. */
export default async function funnelEvent(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  if (!consumeRateLimit(`funnel:${readClientAddress(req.headers)}`, { limit: 30 }).ok) {
    res.status(429).json({ error: 'Trop de requêtes.' })
    return
  }

  const event = parseFunnelEvent(req.body)
  if (!event) {
    res.status(400).json({ error: 'Événement invalide.' })
    return
  }

  try {
    await graphqlAdminRequest(
      `mutation IncrementAppFunnel($platform: String!, $step: String!) {
        increment_app_funnel(args: { p_platform: $platform, p_step: $step }) { count }
      }`,
      event,
    )
    res.status(200).json({ ok: true })
  } catch (error) {
    console.error('[funnel-event]', error)
    res.status(500).json({ error: 'Enregistrement impossible.' })
  }
}
