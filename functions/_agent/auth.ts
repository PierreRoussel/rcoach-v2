import { graphqlAdminRequest } from '../_exercise/hasura.ts'
import { hashToken } from './token-crypto.ts'
import type { AgentScope } from './scopes.ts'
import { normalizeScopes } from './scopes.ts'

export type AgentTokenRow = {
  id: string
  user_id: string
  scopes: string[]
  expires_at: string | null
  revoked_at: string | null
}

export class AgentAuthError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'AgentAuthError'
  }
}

export async function resolveAgentBearer(
  bearer: string,
): Promise<{ token: AgentTokenRow; scopes: AgentScope[] }> {
  if (!bearer.startsWith('rca_')) {
    throw new AgentAuthError(401, 'Token agent invalide.')
  }

  const tokenHash = hashToken(bearer)
  const data = await graphqlAdminRequest<{
    agent_access_tokens: AgentTokenRow[]
  }>(
    `query AgentTokenByHash($hash: String!) {
      agent_access_tokens(where: { token_hash: { _eq: $hash } }, limit: 1) {
        id
        user_id
        scopes
        expires_at
        revoked_at
      }
    }`,
    { hash: tokenHash },
  )

  const token = data.agent_access_tokens[0]
  if (!token) {
    throw new AgentAuthError(401, 'Token agent invalide.')
  }
  if (token.revoked_at) {
    throw new AgentAuthError(401, 'Token révoqué.')
  }
  if (token.expires_at && new Date(token.expires_at).getTime() <= Date.now()) {
    throw new AgentAuthError(401, 'Token expiré.')
  }

  return { token, scopes: normalizeScopes(token.scopes) }
}

export async function touchTokenLastUsed(tokenId: string): Promise<void> {
  await graphqlAdminRequest(
    `mutation TouchAgentToken($id: uuid!, $at: timestamptz!) {
      update_agent_access_tokens_by_pk(
        pk_columns: { id: $id }
        _set: { last_used_at: $at, updated_at: $at }
      ) { id }
    }`,
    { id: tokenId, at: new Date().toISOString() },
  )
}

export async function createPatForUser(input: {
  userId: string
  label: string
  scopes: AgentScope[]
  tokenHash: string
  tokenPrefix: string
  expiresAt?: string | null
}): Promise<{ id: string }> {
  const data = await graphqlAdminRequest<{
    insert_agent_access_tokens_one: { id: string }
  }>(
    `mutation InsertAgentPat(
      $user_id: uuid!
      $label: String!
      $scopes: [String!]!
      $token_hash: String!
      $token_prefix: String!
      $expires_at: timestamptz
    ) {
      insert_agent_access_tokens_one(object: {
        user_id: $user_id
        label: $label
        scopes: $scopes
        token_hash: $token_hash
        token_prefix: $token_prefix
        expires_at: $expires_at
      }) { id }
    }`,
    {
      user_id: input.userId,
      label: input.label,
      scopes: input.scopes,
      token_hash: input.tokenHash,
      token_prefix: input.tokenPrefix,
      expires_at: input.expiresAt ?? null,
    },
  )
  return data.insert_agent_access_tokens_one
}

export async function revokePatForUser(input: {
  userId: string
  tokenId: string
}): Promise<boolean> {
  const data = await graphqlAdminRequest<{
    update_agent_access_tokens: { affected_rows: number }
  }>(
    `mutation RevokeAgentPat($id: uuid!, $user_id: uuid!, $at: timestamptz!) {
      update_agent_access_tokens(
        where: {
          id: { _eq: $id }
          user_id: { _eq: $user_id }
          revoked_at: { _is_null: true }
        }
        _set: { revoked_at: $at, updated_at: $at }
      ) { affected_rows }
    }`,
    { id: input.tokenId, user_id: input.userId, at: new Date().toISOString() },
  )
  return data.update_agent_access_tokens.affected_rows > 0
}
