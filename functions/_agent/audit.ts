import { graphqlAdminRequest } from '../_exercise/hasura.ts'

export async function writeAuditLog(input: {
  userId: string
  accessTokenId?: string | null
  tool: string
  scopesUsed: string[]
  requestId?: string | null
  status: string
}): Promise<void> {
  await graphqlAdminRequest(
    `mutation InsertAgentAudit(
      $user_id: uuid!
      $access_token_id: uuid
      $tool: String!
      $scopes_used: [String!]!
      $request_id: String
      $status: String!
    ) {
      insert_agent_audit_logs_one(object: {
        user_id: $user_id
        access_token_id: $access_token_id
        tool: $tool
        scopes_used: $scopes_used
        request_id: $request_id
        status: $status
      }) { id }
    }`,
    {
      user_id: input.userId,
      access_token_id: input.accessTokenId ?? null,
      tool: input.tool,
      scopes_used: input.scopesUsed,
      request_id: input.requestId ?? null,
      status: input.status,
    },
  )
}
