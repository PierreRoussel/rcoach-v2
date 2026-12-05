export function buildAuthorizationServerMetadata(baseUrl: string) {
  const root = baseUrl.replace(/\/$/, '')
  return {
    issuer: root,
    authorization_endpoint: `${appOrigin()}/oauth/agent/authorize`,
    token_endpoint: `${root}/agent-oauth`,
    revocation_endpoint: `${root}/agent-oauth`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [
      'read:workouts',
      'read:nutrition',
      'read:weight',
      'write:nutrition_targets',
      'write:goals',
      'write:schedule',
      'write:templates',
      'write:exercises',
    ],
  }
}

export function buildProtectedResourceMetadata(mcpUrl: string, asBaseUrl: string) {
  return {
    resource: mcpUrl.replace(/\/$/, ''),
    authorization_servers: [asBaseUrl.replace(/\/$/, '')],
    bearer_methods_supported: ['header'],
    scopes_supported: [
      'read:workouts',
      'read:nutrition',
      'read:weight',
      'write:nutrition_targets',
      'write:goals',
      'write:schedule',
      'write:templates',
      'write:exercises',
    ],
  }
}

function appOrigin(): string {
  const fromEnv =
    process.env.RCOACH_APP_ORIGIN ??
    process.env.VITE_PUBLIC_APP_URL ??
    process.env.VITE_LEGAL_BASE_URL
  return (fromEnv ?? 'https://rcoach.fr').replace(/\/$/, '')
}

export function functionsBaseUrl(): string {
  return (
    process.env.NHOST_FUNCTIONS_URL?.replace(/\/$/, '') ??
    'https://local.functions.nhost.run/v1'
  )
}

export function mcpPublicUrl(): string {
  return process.env.RCOACH_MCP_URL?.replace(/\/$/, '') ?? `${functionsBaseUrl()}/mcp`
}
