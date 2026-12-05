import { describe, expect, it } from 'vitest'

import { isRedirectUriAllowed } from './redirect-uri'

describe('isRedirectUriAllowed', () => {
  it('allows exact and localhost any port', () => {
    const allow = [
      'https://claude.ai/api/mcp/auth_callback',
      'http://127.0.0.1:*',
      'http://localhost:*',
    ]
    expect(
      isRedirectUriAllowed('https://claude.ai/api/mcp/auth_callback', allow),
    ).toBe(true)
    expect(isRedirectUriAllowed('http://127.0.0.1:54321/callback', allow)).toBe(
      true,
    )
    expect(isRedirectUriAllowed('http://localhost:3000/cb', allow)).toBe(true)
    expect(isRedirectUriAllowed('https://evil.example/cb', allow)).toBe(false)
  })
})
