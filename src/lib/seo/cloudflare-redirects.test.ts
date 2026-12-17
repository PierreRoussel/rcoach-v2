import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

type RedirectRule = { from: string; to: string; status: number }

function readRedirects(): RedirectRule[] {
  const file = path.resolve(__dirname, '../../../public/_redirects')
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [from = '', to = '', status = '302'] = line.split(/\s+/)
      return { from, to, status: Number(status) }
    })
}

describe('public/_redirects', () => {
  const rules = readRedirects()

  it('redirects legacy legal URLs with a server-side 301', () => {
    const target = (from: string) => rules.find((rule) => rule.from === from)

    expect(target('/cgu')).toEqual({ from: '/cgu', to: '/legal/terms', status: 301 })
    expect(target('/confidentialite')).toEqual({
      from: '/confidentialite',
      to: '/legal/privacy',
      status: 301,
    })
  })

  it('redirects the short account deletion URL (Google Play) with a 301', () => {
    expect(rules.find((rule) => rule.from === '/suppression-compte')).toEqual({
      from: '/suppression-compte',
      to: '/legal/suppression-compte',
      status: 301,
    })
  })

  it('never shadows the SPA fallback with a catch-all or a 404 rule', () => {
    for (const rule of rules) {
      expect(rule.from, rule.from).not.toContain('*')
      expect(rule.status, rule.from).not.toBe(404)
      expect(rule.from).not.toMatch(/^\/(app|coach|auth|share|oauth)(\/|$)/)
    }
  })

  it('ships no 404.html (Cloudflare would stop serving index.html for client routes)', () => {
    expect(fs.existsSync(path.resolve(__dirname, '../../../public/404.html'))).toBe(false)
  })
})

describe('public/_headers', () => {
  const headers = fs.readFileSync(path.resolve(__dirname, '../../../public/_headers'), 'utf8')

  function cacheControlFor(pattern: string): string | undefined {
    const lines = headers.split(/\r?\n/)
    const start = lines.findIndex((line) => line.trim() === pattern)
    if (start === -1) return undefined
    for (const line of lines.slice(start + 1)) {
      if (!/^\s/.test(line)) break
      const match = /^\s+Cache-Control:\s*(.+)$/.exec(line)
      if (match) return match[1]?.trim()
    }
    return undefined
  }

  it('caches public images for 30 days but keeps HTML revalidated', () => {
    for (const pattern of ['/marketing/*', '/blog/covers/*', '/onboarding/*']) {
      expect(cacheControlFor(pattern), pattern).toMatch(/max-age=2592000/)
    }
    expect(cacheControlFor('/*.html')).toMatch(/max-age=0/)
  })
})
