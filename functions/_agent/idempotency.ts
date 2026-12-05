import { graphqlAdminRequest } from '../_exercise/hasura.ts'

export async function getIdempotentResponse(input: {
  userId: string
  clientRequestId: string
}): Promise<unknown | null> {
  const data = await graphqlAdminRequest<{
    agent_idempotency_keys_by_pk: { response_json: unknown } | null
  }>(
    `query AgentIdempotency($user_id: uuid!, $client_request_id: String!) {
      agent_idempotency_keys_by_pk(
        user_id: $user_id
        client_request_id: $client_request_id
      ) { response_json }
    }`,
    { user_id: input.userId, client_request_id: input.clientRequestId },
  )
  return data.agent_idempotency_keys_by_pk?.response_json ?? null
}

export async function saveIdempotentResponse(input: {
  userId: string
  clientRequestId: string
  tool: string
  response: unknown
}): Promise<void> {
  await graphqlAdminRequest(
    `mutation UpsertAgentIdempotency(
      $user_id: uuid!
      $client_request_id: String!
      $tool: String!
      $response_json: jsonb!
    ) {
      insert_agent_idempotency_keys_one(
        object: {
          user_id: $user_id
          client_request_id: $client_request_id
          tool: $tool
          response_json: $response_json
        }
        on_conflict: {
          constraint: agent_idempotency_keys_pkey
          update_columns: [response_json, tool]
        }
      ) { user_id }
    }`,
    {
      user_id: input.userId,
      client_request_id: input.clientRequestId,
      tool: input.tool,
      response_json: input.response,
    },
  )
}
