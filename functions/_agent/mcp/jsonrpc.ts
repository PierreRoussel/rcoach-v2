import type { AgentScope } from '../scopes.ts'
import { hasRequiredScopes } from '../scopes.ts'
import { getTool, listToolDescriptors } from '../tools/registry.ts'
import { writeAuditLog } from '../audit.ts'
import { consumePersistentRateLimit } from '../rate-limit.ts'
import { BoundsError, toBusinessError } from '../bounds.ts'
import {
  getIdempotentResponse,
  saveIdempotentResponse,
} from '../idempotency.ts'
import { touchTokenLastUsed } from '../auth.ts'

export type JsonRpcId = string | number | null

export type JsonRpcRequest = {
  jsonrpc?: string
  id?: JsonRpcId
  method?: string
  params?: Record<string, unknown>
}

export type McpAuthContext = {
  userId: string
  tokenId: string
  scopes: AgentScope[]
}

type ToolHandlerCtx = {
  userId: string
  scopes: readonly AgentScope[]
}

export async function handleMcpJsonRpc(
  body: unknown,
  auth: McpAuthContext,
): Promise<unknown> {
  const messages = Array.isArray(body) ? body : [body]
  const results: unknown[] = []

  for (const raw of messages) {
    const msg = raw as JsonRpcRequest
    if (!msg || typeof msg !== 'object') {
      results.push(errorResult(null, -32600, 'Invalid Request'))
      continue
    }

    // Notifications have no id — acknowledge by empty
    if (msg.id === undefined && msg.method?.startsWith('notifications/')) {
      continue
    }

    const id = msg.id ?? null
    const method = msg.method ?? ''

    try {
      if (method === 'initialize') {
        results.push({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'rcoach', version: '1.0.0' },
          },
        })
        continue
      }

      if (method === 'ping') {
        results.push({ jsonrpc: '2.0', id, result: {} })
        continue
      }

      if (method === 'tools/list') {
        const tools = listToolDescriptors().map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
        }))
        results.push({ jsonrpc: '2.0', id, result: { tools } })
        continue
      }

      if (method === 'tools/call') {
        const params = msg.params ?? {}
        const name = typeof params.name === 'string' ? params.name : ''
        const args =
          params.arguments && typeof params.arguments === 'object'
            ? (params.arguments as Record<string, unknown>)
            : {}
        const result = await callTool(auth, name, args)
        results.push({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result, null, 2),
              },
            ],
            structuredContent: result,
          },
        })
        continue
      }

      results.push(errorResult(id, -32601, `Method not found: ${method}`))
    } catch (caught) {
      const error = toBusinessError(caught)
      // Seules les erreurs métier (bornes, droits, quota) sont lisibles par l'agent.
      const isBounds = error instanceof BoundsError
      if (!isBounds) console.error('[mcp] tool', error)
      const message = isBounds
        ? error.message
        : 'Erreur interne du tool. Vérifiez les arguments, puis réessayez.'
      results.push({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: message }],
          isError: true,
        },
      })
    }
  }

  if (!Array.isArray(body)) {
    return results[0] ?? { jsonrpc: '2.0', id: null, result: {} }
  }
  return results
}

function errorResult(id: JsonRpcId, code: number, message: string) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

async function callTool(
  auth: McpAuthContext,
  toolName: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const tool = getTool(toolName)
  if (!tool) {
    throw new BoundsError(404, `Tool inconnu: ${toolName}`)
  }

  const rate = await consumePersistentRateLimit(`mcp:${auth.tokenId}`)
  if (!rate.ok) {
    throw new BoundsError(429, 'Trop de requêtes.')
  }

  if (!hasRequiredScopes(auth.scopes, tool.requiredScopes)) {
    await writeAuditLog({
      userId: auth.userId,
      accessTokenId: auth.tokenId,
      tool: tool.name,
      scopesUsed: [...auth.scopes],
      status: 'forbidden_scope',
    })
    throw new BoundsError(403, 'Scope insuffisant.')
  }

  const clientRequestId =
    typeof args.client_request_id === 'string' ? args.client_request_id : null
  if (clientRequestId) {
    const cached = await getIdempotentResponse({
      userId: auth.userId,
      clientRequestId,
    })
    if (cached !== null) return { idempotent: true, result: cached }
  }

  await touchTokenLastUsed(auth.tokenId)

  const ctx: ToolHandlerCtx = {
    userId: auth.userId,
    scopes: auth.scopes,
  }

  try {
    const result = await tool.handler(ctx, args)
    await writeAuditLog({
      userId: auth.userId,
      accessTokenId: auth.tokenId,
      tool: tool.name,
      scopesUsed: tool.requiredScopes,
      requestId: clientRequestId,
      status: 'ok',
    })
    if (clientRequestId) {
      await saveIdempotentResponse({
        userId: auth.userId,
        clientRequestId,
        tool: tool.name,
        response: result,
      })
    }
    return result
  } catch (error) {
    await writeAuditLog({
      userId: auth.userId,
      accessTokenId: auth.tokenId,
      tool: tool.name,
      scopesUsed: tool.requiredScopes,
      requestId: clientRequestId,
      status: 'error',
    })
    throw error
  }
}
