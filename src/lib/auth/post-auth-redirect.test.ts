import { describe, expect, it } from 'vitest'

import {
  COACH_COCKPIT_RETURN_TO,
  isAllowedPostAuthReturnPath,
  resolveSafePostAuthReturnPath,
} from './post-auth-redirect'

describe('post-auth-redirect', () => {
  it('allows coach cockpit and nested coach routes', () => {
    expect(isAllowedPostAuthReturnPath(COACH_COCKPIT_RETURN_TO)).toBe(true)
    expect(isAllowedPostAuthReturnPath('/coach/programs')).toBe(true)
    expect(isAllowedPostAuthReturnPath('/coach/clients?tab=pending')).toBe(true)
  })

  it('allows app and oauth agent paths used elsewhere', () => {
    expect(isAllowedPostAuthReturnPath('/app')).toBe(true)
    expect(isAllowedPostAuthReturnPath('/app/diet')).toBe(true)
    expect(isAllowedPostAuthReturnPath('/oauth/agent/authorize?client_id=x')).toBe(true)
  })

  it('rejects open redirects and external URLs', () => {
    expect(isAllowedPostAuthReturnPath('//evil.example')).toBe(false)
    expect(isAllowedPostAuthReturnPath('https://evil.example')).toBe(false)
    expect(isAllowedPostAuthReturnPath('/marketing')).toBe(false)
  })

  it('resolves safe return path or fallback', () => {
    expect(resolveSafePostAuthReturnPath('/coach', '/app')).toBe('/coach')
    expect(resolveSafePostAuthReturnPath('//evil', '/app')).toBe('/app')
    expect(resolveSafePostAuthReturnPath(undefined, '/app/onboarding')).toBe('/app/onboarding')
  })
})