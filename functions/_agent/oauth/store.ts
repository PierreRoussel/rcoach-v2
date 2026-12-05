import { randomBytes } from 'node:crypto'
import { graphqlAdminRequest } from '../../_exercise/hasura.ts'
import { hashToken, generatePatSecret } from '../token-crypto.ts'
import type { AgentScope } from '../scopes.ts'
import { normalizeScopes } from '../scopes.ts'
import { isRedirectUriAllowed } from './redirect-uri.ts'

export type OAuthClient = {
  id: string
  slug: string
  name: string
  redirect_uris: string[]
  is_active: boolean
}

export async function getMcpPublicClient(): Promise<OAuthClient> {
  const data = await graphqlAdminRequest<{
    agent_oauth_clients: OAuthClient[]
  }>(
    `query McpPublicClient {
      agent_oauth_clients(where: { slug: { _eq: "mcp-public" }, is_active: { _eq: true } }, limit: 1) {
        id slug name redirect_uris is_active
      }
    }`,
  )
  const client = data.agent_oauth_clients[0]
  if (!client) {
    throw new Error('Client MCP mcp-public introuvable — migration requise.')
  }
  return client
}

export async function getClientById(id: string): Promise<OAuthClient | null> {
  const data = await graphqlAdminRequest<{
    agent_oauth_clients_by_pk: OAuthClient | null
  }>(
    `query OAuthClient($id: uuid!) {
      agent_oauth_clients_by_pk(id: $id) {
        id slug name redirect_uris is_active
      }
    }`,
    { id },
  )
  const client = data.agent_oauth_clients_by_pk
  if (!client?.is_active) return null
  return client
}

export function assertRedirect(client: OAuthClient, redirectUri: string) {
  if (!isRedirectUriAllowed(redirectUri, client.redirect_uris ?? [])) {
    throw new OAuthError(400, 'invalid_request', 'redirect_uri non autorisée.')
  }
}

export class OAuthError extends Error {
  constructor(
    readonly statusCode: number,
    readonly error: string,
    message: string,
  ) {
    super(message)
    this.name = 'OAuthError'
  }
}

export async function createAuthorizationCode(input: {
  client: OAuthClient
  userId: string
  scopes: AgentScope[]
  redirectUri: string
  codeChallenge: string
}): Promise<{ code: string }> {
  assertRedirect(input.client, input.redirectUri)
  const code = `ac_${randomBytes(24).toString('base64url')}`
  const codeHash = hashToken(code)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()

  await graphqlAdminRequest(
    `mutation InsertAuthCode(
      $code_hash: String!
      $client_id: uuid!
      $user_id: uuid!
      $scopes: [String!]!
      $redirect_uri: String!
      $code_challenge: String!
      $expires_at: timestamptz!
    ) {
      insert_agent_oauth_auth_codes_one(object: {
        code_hash: $code_hash
        client_id: $client_id
        user_id: $user_id
        scopes: $scopes
        redirect_uri: $redirect_uri
        code_challenge: $code_challenge
        code_challenge_method: "S256"
        expires_at: $expires_at
      }) { id }
    }`,
    {
      code_hash: codeHash,
      client_id: input.client.id,
      user_id: input.userId,
      scopes: input.scopes,
      redirect_uri: input.redirectUri,
      code_challenge: input.codeChallenge,
      expires_at: expiresAt,
    },
  )

  return { code }
}

export async function exchangeAuthorizationCode(input: {
  code: string
  redirectUri: string
  codeVerifier: string
  clientId?: string
}): Promise<{
  access_token: string
  token_type: 'bearer'
  expires_in: number
  refresh_token: string
  scope: string
}> {
  const { verifyPkceS256 } = await import('./pkce.ts')
  const codeHash = hashToken(input.code)

  const data = await graphqlAdminRequest<{
    agent_oauth_auth_codes: Array<{
      id: string
      client_id: string
      user_id: string
      scopes: string[]
      redirect_uri: string
      code_challenge: string
      expires_at: string
      used_at: string | null
    }>
  }>(
    `query AuthCode($hash: String!) {
      agent_oauth_auth_codes(where: { code_hash: { _eq: $hash } }, limit: 1) {
        id client_id user_id scopes redirect_uri code_challenge expires_at used_at
      }
    }`,
    { hash: codeHash },
  )

  const row = data.agent_oauth_auth_codes[0]
  if (!row || row.used_at) {
    throw new OAuthError(400, 'invalid_grant', 'Code invalide ou déjà utilisé.')
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    throw new OAuthError(400, 'invalid_grant', 'Code expiré.')
  }
  if (row.redirect_uri !== input.redirectUri) {
    throw new OAuthError(400, 'invalid_grant', 'redirect_uri mismatch.')
  }
  if (!verifyPkceS256(input.codeVerifier, row.code_challenge)) {
    throw new OAuthError(400, 'invalid_grant', 'PKCE verification failed.')
  }

  await graphqlAdminRequest(
    `mutation MarkAuthCodeUsed($id: uuid!, $at: timestamptz!) {
      update_agent_oauth_auth_codes_by_pk(
        pk_columns: { id: $id }
        _set: { used_at: $at }
      ) { id }
    }`,
    { id: row.id, at: new Date().toISOString() },
  )

  const scopes = normalizeScopes(row.scopes)
  const access = generatePatSecret()
  const refresh = generatePatSecret()
  const expiresIn = 30 * 24 * 60 * 60
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString()

  const inserted = await graphqlAdminRequest<{
    insert_agent_access_tokens_one: { id: string }
  }>(
    `mutation InsertOAuthAccess(
      $user_id: uuid!
      $client_id: uuid!
      $scopes: [String!]!
      $token_hash: String!
      $token_prefix: String!
      $expires_at: timestamptz!
      $label: String!
    ) {
      insert_agent_access_tokens_one(object: {
        user_id: $user_id
        client_id: $client_id
        scopes: $scopes
        token_hash: $token_hash
        token_prefix: $token_prefix
        expires_at: $expires_at
        label: $label
      }) { id }
    }`,
    {
      user_id: row.user_id,
      client_id: row.client_id,
      scopes,
      token_hash: access.tokenHash,
      token_prefix: access.tokenPrefix,
      expires_at: expiresAt,
      label: 'MCP OAuth',
    },
  )

  await graphqlAdminRequest(
    `mutation InsertRefresh(
      $user_id: uuid!
      $client_id: uuid!
      $access_token_id: uuid!
      $token_hash: String!
      $expires_at: timestamptz!
    ) {
      insert_agent_refresh_tokens_one(object: {
        user_id: $user_id
        client_id: $client_id
        access_token_id: $access_token_id
        token_hash: $token_hash
        expires_at: $expires_at
      }) { id }
    }`,
    {
      user_id: row.user_id,
      client_id: row.client_id,
      access_token_id: inserted.insert_agent_access_tokens_one.id,
      token_hash: refresh.tokenHash,
      expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
    },
  )

  return {
    access_token: access.plaintext,
    token_type: 'bearer',
    expires_in: expiresIn,
    refresh_token: refresh.plaintext,
    scope: scopes.join(' '),
  }
}
