import { readBearerToken, readJsonBody } from '../_billing/auth.ts'
import { applyFunctionCors, handleFunctionCorsPreflight } from '../_shared/cors.ts'
import { AgentAuthError, resolveAgentBearer } from '../_agent/auth.ts'
import { handleMcpJsonRpc } from '../_agent/mcp/jsonrpc.ts'
import {
  buildAuthorizationServerMetadata,
  buildProtectedResourceMetadata,
  functionsBaseUrl,
  mcpPublicUrl,
} from '../_agent/oauth/metadata.ts'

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

export default async function handler(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) return
  applyFunctionCors(req, res)

  const mcpUrl = mcpPublicUrl()
  const asBase = functionsBaseUrl()
  const resourceMetadataUrl = `${asBase}/mcp?view=oauth-protected-resource`

  try {
    if (req.method === 'GET') {
      const view = readQuery(req, 'view')
      if (view === 'oauth-protected-resource') {
        res.status(200).json(buildProtectedResourceMetadata(mcpUrl, asBase))
        return
      }
      if (view === 'oauth-authorization-server') {
        res.status(200).json(buildAuthorizationServerMetadata(asBase))
        return
      }
      // MCP discovery hint for humans / Cursor
      res.status(200).json({
        name: 'RCoach MCP',
        transport: 'streamable-http',
        mcp_url: mcpUrl,
        authorization: {
          protected_resource_metadata: resourceMetadataUrl,
          authorization_server_metadata: `${asBase}/agent-oauth?view=as`,
        },
        instructions:
          'Ajoutez cette URL MCP dans Claude / ChatGPT / Cursor. L’auth OAuth s’ouvre sur RCoach.',
      })
      return
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' })
      return
    }

    const bearer = readBearerToken(req.headers)
    if (!bearer) {
      setHeader(
        res,
        'WWW-Authenticate',
        `Bearer realm="rcoach", resource_metadata="${resourceMetadataUrl}"`,
      )
      res.status(401).json({
        jsonrpc: '2.0',
        error: { code: -32001, message: 'Authorization Bearer requis' },
        id: null,
      })
      return
    }

    const { token, scopes } = await resolveAgentBearer(bearer)
    const body = readJsonBody(req.body) ?? req.body
    const response = await handleMcpJsonRpc(body, {
      userId: token.user_id,
      tokenId: token.id,
      scopes,
    })

    setHeader(res, 'Content-Type', 'application/json')
    res.status(200).json(response)
  } catch (error) {
    if (error instanceof AgentAuthError) {
      setHeader(
        res,
        'WWW-Authenticate',
        `Bearer realm="rcoach", resource_metadata="${resourceMetadataUrl}"`,
      )
      res.status(error.statusCode).json({
        jsonrpc: '2.0',
        error: { code: -32001, message: error.message },
        id: null,
      })
      return
    }
    console.error('[mcp]', error)
    res.status(500).json({
      jsonrpc: '2.0',
      error: {
        code: -32603,
        message: error instanceof Error ? error.message : 'Internal error',
      },
      id: null,
    })
  }
}
