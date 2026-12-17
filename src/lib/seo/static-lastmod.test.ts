import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { MARKETING_STATIC_PATHS } from '../../../scripts/lib/public-routes.mjs'
import {
  listStaticPageLastmodByPath,
  pageSourceFiles,
  routeFileCandidates,
} from '../../../scripts/lib/static-lastmod.mjs'

describe('static page lastmod', () => {
  it('maps public paths to marketing or root route files', () => {
    expect(routeFileCandidates('/')).toEqual(['routes/_marketing/index.tsx'])
    expect(routeFileCandidates('/legal/terms')).toContain('routes/legal/terms.tsx')
    expect(routeFileCandidates('/tarifs/')).toContain('routes/_marketing/tarifs.tsx')
  })

  it('finds a source file for every static marketing page, with its content imports', () => {
    for (const routePath of MARKETING_STATIC_PATHS) {
      expect(pageSourceFiles(routePath).length, routePath).toBeGreaterThan(0)
    }
    const terms = pageSourceFiles('/legal/terms').map((file) => file.split(path.sep).join('/'))
    expect(terms.some((file) => file.endsWith('src/content/legal/terms.ts'))).toBe(true)
  })

  it('returns real commit dates only (or nothing on a shallow clone)', () => {
    const lastmod = listStaticPageLastmodByPath(['/', '/tarifs'])
    for (const value of Object.values(lastmod)) {
      expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })
})
