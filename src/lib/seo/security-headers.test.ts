/**
 * En-têtes de sécurité Cloudflare Pages (`public/_headers`, audit sécurité M1).
 * La CSP est en Report-Only : elle signale sans bloquer. Si le script inline de
 * `index.html` change, recalculer son empreinte sha256 et la mettre à jour dans `_headers`.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

function readGlobalHeaders(): Map<string, string> {
  const lines = fs.readFileSync(path.join(ROOT, 'public/_headers'), 'utf8').split(/\r?\n/)
  const headers = new Map<string, string>()
  let inGlobal = false
  for (const line of lines) {
    if (!line.trim()) continue
    if (!/^\s/.test(line)) {
      inGlobal = line.trim() === '/*'
      continue
    }
    if (!inGlobal) continue
    const separator = line.indexOf(':')
    headers.set(line.slice(0, separator).trim().toLowerCase(), line.slice(separator + 1).trim())
  }
  return headers
}

function inlineScriptHashes(): string[] {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/\r\n/g, '\n')
  const hashes: string[] = []
  for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    const attributes = match[1] ?? ''
    if (/\bsrc=|type="(module|application\/ld\+json)"/.test(attributes)) continue
    hashes.push(`'sha256-${createHash('sha256').update(match[2] ?? '').digest('base64')}'`)
  }
  return hashes
}

describe('public/_headers — en-têtes de sécurité', () => {
  const headers = readGlobalHeaders()

  it('garde les protections existantes et ajoute HSTS et Permissions-Policy', () => {
    expect(headers.get('x-frame-options')).toBe('DENY')
    expect(headers.get('x-content-type-options')).toBe('nosniff')
    expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
    expect(headers.get('strict-transport-security')).toMatch(/max-age=\d{7,}/)
    const permissions = headers.get('permissions-policy') ?? ''
    // Caméra : scan de codes-barres en PWA.
    expect(permissions).toContain('camera=(self)')
    expect(permissions).toContain('geolocation=()')
    expect(permissions).toContain('microphone=(self)')
  })

  it('CSP en Report-Only uniquement (jamais bloquante sans validation)', () => {
    expect(headers.has('content-security-policy')).toBe(false)
    const csp = headers.get('content-security-policy-report-only') ?? ''
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.nhost\.run/)
    expect(csp).toMatch(/img-src [^;]*https:\/\/\*\.nhost\.run/)
    expect(csp).not.toMatch(/script-src [^;]*'unsafe-inline'/)
  })

  it('autorise le script inline de index.html par son empreinte', () => {
    const csp = headers.get('content-security-policy-report-only') ?? ''
    const scriptSrc = csp.split(';').find((part) => part.trim().startsWith('script-src')) ?? ''
    const hashes = inlineScriptHashes()
    expect(hashes.length).toBeGreaterThan(0)
    for (const hash of hashes) {
      expect(scriptSrc).toContain(hash)
    }
  })
})
