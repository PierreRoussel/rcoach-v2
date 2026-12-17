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
