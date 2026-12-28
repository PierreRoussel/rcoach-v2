import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import { clientIpRateLimitKey } from '../_agent/client-ip.ts'
import { consumePersistentRateLimit } from '../_agent/rate-limit.ts'
import { applyFunctionCors, handleFunctionCorsPreflight } from '../_shared/cors.ts'
import {
  buildAuthorizationServerMetadata,
  functionsBaseUrl,
  mcpPublicUrl,
} from '../_agent/oauth/metadata.ts'
import {
  createAuthorizationCode,
  exchangeAuthorizationCode,
  getMcpPublicClient,
  OAuthError,
} from '../_agent/oauth/store.ts'
import { DEFAULT_PAT_SCOPES, normalizeScopes } from '../_agent/scopes.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
  query?: Record<string, string | string[] | undefined>
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
  set?: (header: string, value: string) => FunctionResponse
  setHeader?: (header: string, value: string) => FunctionResponse
  send?: (body?: string) => void
  end?: () => void
}

function readQuery(req: FunctionRequest, key: string): string | undefined {
  const raw = req.query?.[key]
  return Array.isArray(raw) ? raw[0] : raw
}

function setHeader(res: FunctionResponse, name: string, value: string) {
  if (res.setHeader) res.setHeader(name, value)
  else res.set?.(name, value)
}

function rejectTooManyRequests(res: FunctionResponse) {
  res.status(429).json({
    error: 'temporarily_unavailable',
    error_description: 'Trop de demandes, réessayez plus tard.',
  })
}

export default async function handler(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return
  applyFunctionCors(req, res)

  try {
    // Large : Claude et ChatGPT échangent les codes de tous leurs utilisateurs depuis
    // quelques adresses de serveurs.
    const ipKey = clientIpRateLimitKey('agent-oauth', req.headers)
    if (ipKey && !(await consumePersistentRateLimit(ipKey, { limit: 600, windowMs: 60_000 })).ok) {
      rejectTooManyRequests(res)
      return
    }

    const view = readQuery(req, 'view') ?? readQuery(req, 'metadata')

    if (req.method === 'GET') {
      if (view === 'as' || view === 'oauth-authorization-server') {
        res.status(200).json(buildAuthorizationServerMetadata(functionsBaseUrl()))
        return
      }
      if (view === 'client') {
        const client = await getMcpPublicClient()
        res.status(200).json({
          client_id: client.id,
          slug: client.slug,
          name: client.name,
          mcp_url: mcpPublicUrl(),
          authorization_endpoint: `${(process.env.RCOACH_APP_ORIGIN ?? process.env.VITE_PUBLIC_APP_URL ?? 'https://rcoach.fr').replace(/\/$/, '')}/oauth/agent/authorize`,
          token_endpoint: `${functionsBaseUrl()}/agent-oauth`,
        })
        return
      }
      res.status(200).json({
        ok: true,
        service: 'agent-oauth',
        mcp_url: mcpPublicUrl(),
        metadata: ['?view=as', '?view=client'],
      })
      return
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method_not_allowed' })
      return
    }

    // Support form-urlencoded token posts from OAuth clients
    let body = readJsonBody<Record<string, unknown>>(req.body)
    if (!body && typeof req.body === 'string' && req.body.includes('=')) {
      const params = new URLSearchParams(req.body)
      body = Object.fromEntries(params.entries())
    }
    body = body ?? {}

    const action =
      typeof body.action === 'string'
        ? body.action
        : typeof body.grant_type === 'string'
          ? 'token'
          : 'unknown'

    if (action === 'create_auth_code') {
      const session = readBearerToken(req.headers)
      if (!session) {
        res.status(401).json({ error: 'unauthorized' })
        return
      }
      const userId = await readUserIdFromAccessToken(session)
      if (!userId) {
        res.status(401).json({ error: 'unauthorized' })
        return
      }

      const rate = await consumePersistentRateLimit(`agent-oauth-code:${userId}`, {
        limit: 30,
        windowMs: 60 * 60_000,
      })
      if (!rate.ok) {
        rejectTooManyRequests(res)
        return
      }

      const redirectUri = String(body.redirect_uri ?? '')
      const codeChallenge = String(body.code_challenge ?? '')
      if (!redirectUri || !codeChallenge) {
        res.status(400).json({ error: 'invalid_request', error_description: 'redirect_uri et code_challenge requis.' })
        return
      }

      const client = await getMcpPublicClient()
      const scopes =
        body.scopes === undefined
          ? DEFAULT_PAT_SCOPES
          : normalizeScopes(
              typeof body.scope === 'string'
                ? String(body.scope).split(/[\s+]+/)
                : body.scopes,
            )

      const { code } = await createAuthorizationCode({
        client,
        userId,
        scopes: scopes.length ? scopes : DEFAULT_PAT_SCOPES,
        redirectUri,
        codeChallenge,
      })

      res.status(200).json({ code, expires_in: 600 })
      return
    }

    if (action === 'token' || body.grant_type === 'authorization_code') {
      const grant = String(body.grant_type ?? 'authorization_code')
      if (grant !== 'authorization_code') {
        res.status(400).json({ error: 'unsupported_grant_type' })
        return
      }
      const token = await exchangeAuthorizationCode({
        code: String(body.code ?? ''),
        redirectUri: String(body.redirect_uri ?? ''),
        codeVerifier: String(body.code_verifier ?? ''),
        clientId: typeof body.client_id === 'string' ? body.client_id : undefined,
      })
      setHeader(res, 'Cache-Control', 'no-store')
      res.status(200).json(token)
      return
    }

    res.status(400).json({ error: 'invalid_request', error_description: `Action inconnue: ${action}` })
  } catch (error) {
    if (error instanceof OAuthError) {
      res.status(error.statusCode).json({
        error: error.error,
        error_description: error.message,
      })
      return
    }
    console.error('[agent-oauth]', error)
    res.status(500).json({
      error: 'server_error',
      error_description: error instanceof Error ? error.message : 'Erreur OAuth',
    })
  }
}
