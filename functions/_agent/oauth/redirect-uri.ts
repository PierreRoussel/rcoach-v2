/** Allow exact match, or localhost/127.0.0.1 any port when pattern ends with :* */
export function isRedirectUriAllowed(redirectUri: string, allowlist: string[]): boolean {
  let parsed: URL
  try {
    parsed = new URL(redirectUri)
  } catch {
    return false
  }

  for (const entry of allowlist) {
    if (entry === redirectUri) return true

    if (entry.endsWith(':*')) {
      const base = entry.slice(0, -2)
      try {
        const pattern = new URL(base.includes('://') ? `${base}0` : base)
        if (
          parsed.protocol === pattern.protocol &&
          parsed.hostname === pattern.hostname &&
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
        ) {
          return true
        }
      } catch {
        // continue
      }
      // pattern like http://127.0.0.1:*
      const m = /^(https?:)\/\/([^/:]+):\*$/.exec(entry)
      if (m && parsed.protocol === `${m[1]}:` && parsed.hostname === m[2]) {
        return true
      }
    }

    // cursor:// scheme exact host match ignore path variants
    if (entry.startsWith('cursor://') && redirectUri.startsWith('cursor://')) {
      try {
        const allowed = new URL(entry)
        if (parsed.protocol === allowed.protocol && parsed.hostname === allowed.hostname) {
          return true
        }
      } catch {
        // continue
      }
    }
  }

  return false
}
