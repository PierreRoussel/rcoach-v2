export function resolveMcpUrl(): string {
  const override = import.meta.env.VITE_RCOACH_MCP_URL as string | undefined
  if (override?.trim()) return override.replace(/\/$/, '')

  const subdomain = import.meta.env.VITE_NHOST_SUBDOMAIN as string | undefined
  const region = (import.meta.env.VITE_NHOST_REGION as string | undefined) ?? 'eu-central-1'
  if (!subdomain?.trim()) {
    return 'https://<subdomain>.functions.eu-central-1.nhost.run/v1/mcp'
  }
  return `https://${subdomain}.functions.${region}.nhost.run/v1/mcp`
}

export function resolveAgentOauthUrl(): string {
  const override = import.meta.env.VITE_AGENT_OAUTH_URL as string | undefined
  if (override?.trim()) return override.replace(/\/$/, '')

  const subdomain = import.meta.env.VITE_NHOST_SUBDOMAIN as string | undefined
  const region = (import.meta.env.VITE_NHOST_REGION as string | undefined) ?? 'eu-central-1'
  if (!subdomain?.trim()) {
    return 'https://<subdomain>.functions.eu-central-1.nhost.run/v1/agent-oauth'
  }
  return `https://${subdomain}.functions.${region}.nhost.run/v1/agent-oauth`
}
