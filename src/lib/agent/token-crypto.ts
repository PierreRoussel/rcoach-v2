import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export function hashToken(plaintext: string): string {
  return createHash('sha256').update(plaintext, 'utf8').digest('hex')
}

export function generatePatSecret(): {
  plaintext: string
  tokenHash: string
  tokenPrefix: string
} {
  const secret = randomBytes(24).toString('base64url')
  const plaintext = `rca_${secret}`
  return {
    plaintext,
    tokenHash: hashToken(plaintext),
    tokenPrefix: plaintext.slice(0, 10),
  }
}

export function safeEqualHex(a: string, b: string): boolean {
  try {
    const left = Buffer.from(a, 'hex')
    const right = Buffer.from(b, 'hex')
    if (left.length !== right.length) {
      return false
    }
    return timingSafeEqual(left, right)
  } catch {
    return false
  }
}
