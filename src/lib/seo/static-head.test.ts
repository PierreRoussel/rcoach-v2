import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { STATIC_HEAD_ATTRIBUTE, removeStaticHeadDefaults } from './static-head'

describe('removeStaticHeadDefaults', () => {
  it('removes every element carrying the static-head marker', () => {
    const removed: string[] = []
    const head = {
      querySelectorAll(selector: string) {
        expect(selector).toBe(`[${STATIC_HEAD_ATTRIBUTE}]`)
        return ['title', 'description'].map((name) => ({ remove: () => removed.push(name) }))
      },
    }

    expect(removeStaticHeadDefaults(head)).toBe(2)
    expect(removed).toEqual(['title', 'description'])
  })
})

describe('index.html SEO defaults', () => {
  const html = readFileSync(path.join(process.cwd(), 'index.html'), 'utf8')

  it('marks every default SEO tag so PageMeta can replace it', () => {
    const tags = html.match(/<(?:meta\s+[^>]*(?:name="(?:description|keywords|twitter:[^"]+)"|property="og:[^"]+")|link\s+[^>]*rel="alternate")[^>]*>/g) ?? []

    expect(tags.length).toBeGreaterThan(8)
    for (const tag of tags) {
      expect(tag, tag).toContain(STATIC_HEAD_ATTRIBUTE)
    }
  })

  it('keeps a fallback title for routes without PageMeta', () => {
    expect(html).toMatch(/<title data-default-title>[^<]+<\/title>/)
  })

  it('declares no site-wide canonical nor a non-existent English alternate', () => {
    expect(html).not.toMatch(/rel="canonical"/)
    expect(html).not.toMatch(/og:locale:alternate/)
    expect(html).not.toMatch(/og-share-default\.svg/)
  })
})
