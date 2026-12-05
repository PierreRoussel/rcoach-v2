import { createHash, timingSafeEqual } from 'node:crypto'

export function verifyPkceS256(codeVerifier: string, codeChallenge: string): boolean {
  const digest = createHash('sha256').update(codeVerifier, 'utf8').digest('base64url')
  try {
    const a = Buffer.from(digest)
    const b = Buffer.from(codeChallenge)
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}
