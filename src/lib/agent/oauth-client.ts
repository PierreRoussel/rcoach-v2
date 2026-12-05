import { resolveAgentOauthUrl } from './mcp-url'
import type { AgentScope } from './scopes'

export async function createMcpAuthCode(input: {
  accessToken: string
  redirectUri: string
  codeChallenge: string
  scopes: AgentScope[]
}): Promise<{ code: string }> {
  const response = await fetch(resolveAgentOauthUrl(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      action: 'create_auth_code',
      redirect_uri: input.redirectUri,
      code_challenge: input.codeChallenge,
      scopes: input.scopes,
    }),
  })

  const payload = (await response.json().catch(() => ({}))) as {
    code?: string
    error_description?: string
    error?: string
  }

  if (!response.ok || !payload.code) {
    throw new Error(
      payload.error_description ?? payload.error ?? `OAuth error (${response.status})`,
    )
  }

  return { code: payload.code }
}
