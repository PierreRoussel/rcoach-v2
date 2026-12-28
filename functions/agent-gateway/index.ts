import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import { applyFunctionCors, handleFunctionCorsPreflight } from '../_shared/cors.ts'
import { writeAuditLog } from '../_agent/audit.ts'
import {
  AgentAuthError,
  createPatForUser,
  resolveAgentBearer,
  revokePatForUser,
  touchTokenLastUsed,
} from '../_agent/auth.ts'
import { BoundsError, toBusinessError } from '../_agent/bounds.ts'
import { getIdempotentResponse, saveIdempotentResponse } from '../_agent/idempotency.ts'
import { consumePersistentRateLimit } from '../_agent/rate-limit.ts'
import {
  DEFAULT_PAT_SCOPES,
  hasRequiredScopes,
  normalizeScopes,
} from '../_agent/scopes.ts'
import { generatePatSecret } from '../_agent/token-crypto.ts'
import {
  buildOpenApiDocument,
  getTool,
  listToolDescriptors,
} from '../_agent/tools/registry.ts'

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

class GatewayError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly extra?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'GatewayError'
  }
}

function readQuery(
  req: FunctionRequest,
  key: string,
): string | undefined {
  const raw = req.query?.[key]
  return Array.isArray(raw) ? raw[0] : raw
}

function functionsBaseUrl(): string {
  return (
    process.env.NHOST_FUNCTIONS_URL?.replace(/\/$/, '') ??
    'https://local.functions.nhost.run/v1'
  )
}

async function handleCreatePat(sessionToken: string, body: Record<string, unknown>) {
  const userId = await readUserIdFromAccessToken(sessionToken)
  if (!userId) {
    throw new GatewayError(401, 'Session invalide.')
  }

  const rate = await consumePersistentRateLimit(`agent-create-pat:${userId}`, {
    limit: 20,
    windowMs: 60 * 60_000,
  })
  if (!rate.ok) {
    throw new GatewayError(429, 'Trop de jetons créés. Réessayez plus tard.', {
      retry_after_ms: rate.retryAfterMs,
    })
  }

  const scopes =
    body.scopes === undefined ? DEFAULT_PAT_SCOPES : normalizeScopes(body.scopes)
  if (scopes.length === 0) {
    throw new GatewayError(400, 'Au moins un scope est requis.')
  }

  const label =
    typeof body.label === 'string' && body.label.trim()
      ? body.label.trim()
      : 'PAT agent'

  const generated = generatePatSecret()
  const row = await createPatForUser({
    userId,
    label,
    scopes,
    tokenHash: generated.tokenHash,
    tokenPrefix: generated.tokenPrefix,
  })

  return {
    id: row.id,
    label,
    scopes,
    token_prefix: generated.tokenPrefix,
    token: generated.plaintext,
    warning: 'Copiez ce secret maintenant — il ne sera plus affiché.',
  }
}

async function handleRevokePat(sessionToken: string, body: Record<string, unknown>) {
  const userId = await readUserIdFromAccessToken(sessionToken)
  if (!userId) {
    throw new GatewayError(401, 'Session invalide.')
  }
  const tokenId = typeof body.token_id === 'string' ? body.token_id : ''
  if (!tokenId) {
    throw new GatewayError(400, 'token_id requis.')
  }
  const ok = await revokePatForUser({ userId, tokenId })
  if (!ok) {
    throw new GatewayError(404, 'Token introuvable ou déjà révoqué.')
  }
  return { revoked: true, token_id: tokenId }
}

async function handleToolCall(agentBearer: string, body: Record<string, unknown>) {
  const toolName = typeof body.tool === 'string' ? body.tool : ''
  const args =
    body.arguments && typeof body.arguments === 'object'
      ? (body.arguments as Record<string, unknown>)
      : body

  const tool = getTool(toolName)
  if (!tool) {
    throw new GatewayError(404, `Tool inconnu: ${toolName || '(vide)'}`)
  }

  const { token, scopes } = await resolveAgentBearer(agentBearer)
  const rate = await consumePersistentRateLimit(`pat:${token.id}`)
  if (!rate.ok) {
    throw new GatewayError(429, 'Trop de requêtes. Réessayez plus tard.', {
      retry_after_ms: rate.retryAfterMs,
    })
  }

  if (!hasRequiredScopes(scopes, tool.requiredScopes)) {
    await writeAuditLog({
      userId: token.user_id,
      accessTokenId: token.id,
      tool: tool.name,
      scopesUsed: [...scopes],
      requestId: typeof body.client_request_id === 'string' ? body.client_request_id : null,
      status: 'forbidden_scope',
    })
    throw new GatewayError(403, 'Scope insuffisant pour ce tool.', {
      required: tool.requiredScopes,
      granted: scopes,
    })
  }

  const clientRequestId =
    typeof body.client_request_id === 'string'
      ? body.client_request_id
      : typeof args.client_request_id === 'string'
        ? args.client_request_id
        : null

  if (clientRequestId) {
    const cached = await getIdempotentResponse({
      userId: token.user_id,
      clientRequestId,
    })
    if (cached !== null) {
      return { idempotent: true, result: cached }
    }
  }

  await touchTokenLastUsed(token.id)

  try {
    const result = await tool.handler(
      { userId: token.user_id, scopes },
      args,
    )
    await writeAuditLog({
      userId: token.user_id,
      accessTokenId: token.id,
      tool: tool.name,
      scopesUsed: tool.requiredScopes,
      requestId: clientRequestId,
      status: 'ok',
    })
    if (clientRequestId) {
      await saveIdempotentResponse({
        userId: token.user_id,
        clientRequestId,
        tool: tool.name,
        response: result,
      })
    }
    return { tool: tool.name, result }
  } catch (caught) {
    const error = toBusinessError(caught)
    const status =
      error instanceof BoundsError
        ? error.statusCode
        : error instanceof AgentAuthError
          ? error.statusCode
          : 500
    await writeAuditLog({
      userId: token.user_id,
      accessTokenId: token.id,
      tool: tool.name,
      scopesUsed: tool.requiredScopes,
      requestId: clientRequestId,
      status: `error_${status}`,
    })
    if (error instanceof BoundsError) {
      const extra = (error as BoundsError & { candidates?: unknown }).candidates
      throw new GatewayError(error.statusCode, error.message, extra ? { candidates: extra } : undefined)
    }
    throw error
  }
}

export default async function handler(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) {
    return
  }
  applyFunctionCors(req, res)

  try {
    if (req.method === 'GET') {
      const view = readQuery(req, 'view')
      if (view === 'openapi') {
        res.status(200).json(
          buildOpenApiDocument(`${functionsBaseUrl()}/agent-gateway`),
        )
        return
      }
      if (view === 'tools' || view === 'mcp') {
        res.status(200).json({
          protocol: 'rcoach-agent-tools/1',
          tools: listToolDescriptors(),
          mcp: {
            transport: 'http',
            note: 'POST action=mcp_list_tools | mcp_call_tool avec Bearer PAT rca_*',
          },
        })
        return
      }
      res.status(200).json({
        ok: true,
        service: 'agent-gateway',
        views: ['tools', 'openapi', 'mcp'],
      })
      return
    }

    if (req.method !== 'POST') {
      throw new GatewayError(405, 'Méthode non supportée.')
    }

    const body = readJsonBody<Record<string, unknown>>(req.body) ?? {}
    const action = typeof body.action === 'string' ? body.action : 'call_tool'
    const bearer = readBearerToken(req.headers)
    if (!bearer) {
      throw new GatewayError(401, 'Authorization Bearer requis.')
    }

    if (action === 'create_pat') {
      res.status(200).json(await handleCreatePat(bearer, body))
      return
    }
    if (action === 'revoke_pat') {
      res.status(200).json(await handleRevokePat(bearer, body))
      return
    }
    if (action === 'mcp_list_tools' || action === 'list_tools') {
      await resolveAgentBearer(bearer)
      res.status(200).json({ tools: listToolDescriptors() })
      return
    }
    if (action === 'mcp_call_tool' || action === 'call_tool') {
      const payload =
        action === 'mcp_call_tool'
          ? {
              tool: body.name,
              arguments: body.arguments,
              client_request_id: body.client_request_id,
            }
          : body
      res.status(200).json(await handleToolCall(bearer, payload as Record<string, unknown>))
      return
    }

    throw new GatewayError(400, `Action inconnue: ${action}`)
  } catch (error) {
    if (error instanceof GatewayError) {
      res.status(error.statusCode).json({
        error: error.message,
        ...(error.extra ?? {}),
      })
      return
    }
    if (error instanceof AgentAuthError) {
      res.status(error.statusCode).json({ error: error.message })
      return
    }
    if (error instanceof BoundsError) {
      res.status(error.statusCode).json({ error: error.message })
      return
    }
    console.error('[agent-gateway]', error)
    res.status(500).json({
      error: 'Erreur serveur agent-gateway.',
    })
  }
}
