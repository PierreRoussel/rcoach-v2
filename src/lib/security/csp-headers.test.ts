/**
 * CSP de `public/_headers` : l'empreinte du script inline est recalculée depuis
 * `index.html`, et les adresses de tesseract.js suivent la version installée.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { disableZodJit } from '@/lib/security/zod-jitless'

const read = (file: string) => readFileSync(join(process.cwd(), file), 'utf8')

const csp = /Content-Security-Policy(?:-Report-Only)?:\s*(.+)/.exec(read('public/_headers'))?.[1] ?? ''
const directive = (name: string) =>
  csp
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .find(([key]) => key === name)
    ?.slice(1) ?? []

/** Scripts inline exécutables (un JSON-LD est une donnée : la CSP ne le bloque pas). */
function executableInlineScripts(html: string): string[] {
  return [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attributes, content]) => !/\bsrc=|application\/(?:ld\+)?json/.test(attributes ?? '') && content?.trim())
    .map(([, , content]) => content!.replaceAll('\r\n', '\n'))
}

describe('CSP (public/_headers)', () => {
  it('l’empreinte de chaque script inline d’index.html est à jour, sans empreinte périmée', () => {
    const expected = executableInlineScripts(read('index.html')).map(
      (content) => `'sha256-${createHash('sha256').update(content).digest('base64')}'`,
    )
    expect(expected.length).toBeGreaterThan(0)
    expect(directive('script-src').filter((source) => source.startsWith("'sha256-"))).toEqual(expected)
  })

  it('n’autorise ni script inline libre ni eval', () => {
    expect(directive('script-src')).not.toContain("'unsafe-inline'")
    expect(directive('script-src')).not.toContain("'unsafe-eval'")
    expect(directive('object-src')).toEqual(["'none'"])
  })

  it('autorise le moteur OCR à la version installée', () => {
    const pkg = JSON.parse(read('node_modules/tesseract.js/package.json')) as {
      version: string
      dependencies: Record<string, string>
    }
    const core = pkg.dependencies['tesseract.js-core']!.replace(/^\D/, '')
    expect(directive('script-src')).toEqual(
      expect.arrayContaining([
        "'wasm-unsafe-eval'",
        `https://cdn.jsdelivr.net/npm/tesseract.js@v${pkg.version}/`,
        `https://cdn.jsdelivr.net/npm/tesseract.js-core@v${core}/`,
      ]),
    )
  })
})

describe('disableZodJit', () => {
  it('règle la configuration réellement lue par Zod, même déjà chargé', () => {
    const previous = z.config().jitless
    try {
      disableZodJit()
      expect(z.config().jitless).toBe(true)
    } finally {
      z.config({ jitless: previous })
    }
  })
})
