import { describe, expect, it } from 'vitest'

import { NOT_FOUND_LINKS, NOT_FOUND_PATH } from '@/content/marketing/not-found'
import { listPublicPrerenderPaths } from '../../../scripts/lib/public-routes.mjs'

describe('page 404', () => {
  it('only links to prerendered public pages', () => {
    const prerendered = new Set(listPublicPrerenderPaths([]))
    for (const link of NOT_FOUND_LINKS) {
      expect(prerendered.has(link.to), link.to).toBe(true)
    }
  })

  it('is never part of the public sitemap paths', () => {
    expect(listPublicPrerenderPaths([])).not.toContain(NOT_FOUND_PATH)
  })
})
