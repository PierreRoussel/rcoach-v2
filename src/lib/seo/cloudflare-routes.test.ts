import { describe, expect, it } from 'vitest'

import { listPublicPrerenderPaths } from '../../../scripts/lib/public-routes.mjs'
import {
  CLOUDFLARE_ROUTES_MAX_RULES,
  PRERENDER_DIR_WILDCARDS,
  buildCloudflareRoutesJson,
  isCoveredByPrerenderWildcard,
  isPrerenderWildcardHub,
} from '../../../scripts/lib/seo-deploy.mjs'

describe('buildCloudflareRoutesJson', () => {
  it('stays under the Cloudflare 100 include+exclude rule limit for the public corpus', () => {
    const routes = buildCloudflareRoutesJson(listPublicPrerenderPaths())
    const ruleCount = routes.include.length + routes.exclude.length

    expect(ruleCount).toBeLessThanOrEqual(CLOUDFLARE_ROUTES_MAX_RULES)
    expect(routes.include).toEqual(['/*'])
    for (const pattern of PRERENDER_DIR_WILDCARDS) {
      expect(routes.exclude).toContain(pattern)
    }
  })

  it('does not list nested prerender paths individually when a directory wildcard covers them', () => {
    const routes = buildCloudflareRoutesJson([
      '/',
      '/blog',
      '/blog/macros-seche-performance',
      '/outils',
      '/outils/bmr',
      '/exercices',
      '/exercices/pectoraux',
      '/modeles-seance',
      '/modeles-seance/full-body-debutant-30',
      '/legal/privacy',
      '/tarifs',
    ])

    expect(routes.exclude).toContain('/blog/*')
    expect(routes.exclude).not.toContain('/blog/macros-seche-performance')
    expect(routes.exclude).not.toContain('/outils/bmr')
    expect(routes.exclude).not.toContain('/exercices/pectoraux')
    expect(routes.exclude).not.toContain('/modeles-seance/full-body-debutant-30')
    expect(routes.exclude).not.toContain('/legal/privacy')
    expect(routes.exclude).toContain('/blog')
    expect(routes.exclude).not.toContain('/blog/')
    expect(routes.exclude).toContain('/outils')
    expect(routes.exclude).not.toContain('/outils/')
    expect(routes.exclude).toContain('/tarifs')
    expect(routes.exclude).toContain('/tarifs/')
  })

  it('throws when rules would exceed the Cloudflare limit', () => {
    const manyLeafPaths = Array.from({ length: 80 }, (_, i) => `/page-${i}`)
    expect(() => buildCloudflareRoutesJson(manyLeafPaths)).toThrow(/100/)
  })
})

describe('isCoveredByPrerenderWildcard', () => {
  it('matches nested paths under known SEO directories', () => {
    expect(isCoveredByPrerenderWildcard('/blog/foo')).toBe(true)
    expect(isCoveredByPrerenderWildcard('/outils/bmr')).toBe(true)
    expect(isCoveredByPrerenderWildcard('/blog')).toBe(false)
    expect(isCoveredByPrerenderWildcard('/tarifs')).toBe(false)
  })
})

describe('isPrerenderWildcardHub', () => {
  it('detects hubs that already have a sibling /* exclude', () => {
    expect(isPrerenderWildcardHub('/blog')).toBe(true)
    expect(isPrerenderWildcardHub('/blog/')).toBe(true)
    expect(isPrerenderWildcardHub('/tarifs')).toBe(false)
  })
})
