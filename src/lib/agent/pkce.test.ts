import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  const digest = createHash('sha256').update(codeVerifier, 'utf8').digest('base64url')
  return digest === codeChallenge
}

describe('pkce s256', () => {
  it('verifies challenge', () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    expect(verifyPkceS256(verifier, challenge)).toBe(true)
    expect(verifyPkceS256(verifier, 'nope')).toBe(false)
  })
})
