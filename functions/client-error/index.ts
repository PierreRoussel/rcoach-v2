import { consumeRateLimit } from '../_agent/rate-limit.ts'
import { buildClientErrorRecord } from '../_errors/handler.ts'
import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import { readClientAddress } from '../_funnel/handler.ts'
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

/** Erreurs non gérées de l'app : possibles avant toute connexion, donc sans jeton. */
export default async function clientError(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  // Adresse gardée en mémoire seulement, le temps de la limite ; plafond global en plus.
  if (
    !consumeRateLimit(`client-error:${readClientAddress(req.headers)}`, { limit: 10 }).ok ||
    !consumeRateLimit('client-error:all', { limit: 200 }).ok
  ) {
    res.status(429).json({ error: 'Trop de requêtes.' })
    return
  }

  const record = buildClientErrorRecord(req.body)
  if (!record) {
    res.status(400).json({ error: 'Signalement invalide.' })
    return
  }

  try {
    await graphqlAdminRequest(
      `mutation RecordClientError(
        $fingerprint: String!, $platform: String!, $source: String!, $message: String!,
        $stack: String!, $route: String!, $version: String!
      ) {
        record_client_error(args: {
          p_fingerprint: $fingerprint, p_platform: $platform, p_source: $source,
          p_message: $message, p_stack: $stack, p_route: $route, p_app_version: $version
        }) { count }
      }`,
      record,
    )
    res.status(200).json({ ok: true })
  } catch (error) {
    console.error('[client-error]', error)
    res.status(500).json({ error: 'Enregistrement impossible.' })
  }
}
