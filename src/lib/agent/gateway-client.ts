function resolveAgentGatewayUrl(): string {
  const override = import.meta.env.VITE_AGENT_GATEWAY_URL as string | undefined
  if (override?.trim()) {
    return override.replace(/\/$/, '')
  }
  const subdomain = import.meta.env.VITE_NHOST_SUBDOMAIN as string | undefined
  const region = (import.meta.env.VITE_NHOST_REGION as string | undefined) ?? 'eu-central-1'
  if (!subdomain?.trim()) {
    throw new Error('VITE_NHOST_SUBDOMAIN manquant pour agent-gateway.')
  }
  return `https://${subdomain}.functions.${region}.nhost.run/v1/agent-gateway`
}

async function postGateway<T>(
  accessToken: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(resolveAgentGatewayUrl(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  })

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string
  } & T

  if (!response.ok) {
    throw new Error(payload.error ?? `Erreur agent-gateway (${response.status}).`)
  }

  return payload
}

export type CreatePatResult = {
  id: string
  label: string
  scopes: string[]
  token_prefix: string
  token: string
  warning: string
}

export function createAgentPat(
  accessToken: string,
  input: { label?: string; scopes?: string[] },
) {
  return postGateway<CreatePatResult>(accessToken, {
    action: 'create_pat',
    label: input.label,
    scopes: input.scopes,
  })
}

export function revokeAgentPat(accessToken: string, tokenId: string) {
  return postGateway<{ revoked: boolean; token_id: string }>(accessToken, {
    action: 'revoke_pat',
    token_id: tokenId,
  })
}
