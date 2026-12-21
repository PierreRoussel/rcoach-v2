import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  MARKETING_STATIC_PATHS,
  listAllSitemapLastmodByPath,
  listExerciseCatalogStaticPaths,
  listSitemapLastmodByPath,
} from '../../../scripts/lib/public-routes.mjs'
import {
  ensureFullGitHistory,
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

  it('dates the exercise hubs from their route and intro content', () => {
    expect(routeFileCandidates('/exercices/pectoraux')).toEqual([
      'routes/_marketing/exercices/$group/index.tsx',
    ])
    for (const routePath of listExerciseCatalogStaticPaths()) {
      const files = pageSourceFiles(routePath).map((file) => file.split(path.sep).join('/'))
      expect(files.some((file) => file.endsWith('src/content/marketing/exercise-intros.ts')), routePath).toBe(
        true,
      )
    }
  })

  it('returns nothing without full history (never the build date)', () => {
    expect(listStaticPageLastmodByPath(['/', '/tarifs'], { hasHistory: () => false })).toEqual({})
  })
})

describe('full git history for lastmod', () => {
  function fakeGit(states: string[]) {
    const calls: string[][] = []
    const run = (args: string[]) => {
      calls.push(args)
      return args[0] === 'rev-parse' ? (states.shift() ?? null) : ''
    }
    return { run, calls }
  }

  it('keeps a full clone as is', () => {
    const { run, calls } = fakeGit(['false'])
    expect(ensureFullGitHistory(run, {})).toBe(true)
    expect(calls).toHaveLength(1)
  })

  it('unshallows a shallow build clone (commits and trees only)', () => {
    const { run, calls } = fakeGit(['true', 'false'])
    expect(ensureFullGitHistory(run, {})).toBe(true)
    expect(calls[1]).toEqual(['fetch', '--unshallow', '--filter=blob:none', '--quiet'])
  })

  it('gives up when the fetch fails, git is missing or unshallow is disabled', () => {
    expect(ensureFullGitHistory(fakeGit(['true', 'true']).run, {})).toBe(false)
    expect(ensureFullGitHistory(fakeGit([]).run, {})).toBe(false)
    const disabled = fakeGit(['true'])
    expect(ensureFullGitHistory(disabled.run, { SITEMAP_GIT_UNSHALLOW: '0' })).toBe(false)
    expect(disabled.calls).toHaveLength(1)
  })
})

describe('content lastmod', () => {
  it('dates each help index from its most recently updated page', () => {
    const lastmod = listSitemapLastmodByPath(
      [],
      [
        { audience: 'coach', path: '/help/coach/a', updatedAt: '2026-11-02' },
        { audience: 'coach', path: '/help/coach/b', updatedAt: '2026-12-01' },
        { audience: 'athlete', path: '/help/athlete/c', updatedAt: '2026-10-15' },
      ] as never,
    )
    expect(lastmod['/help/coach']).toBe('2026-12-01')
    expect(lastmod['/help/athlete']).toBe('2026-10-15')
    expect(lastmod['/help/coach/a']).toBe('2026-11-02')
  })
})

describe('sitemap lastmod (shared by generation and prerender rebuild)', () => {
  it('covers static pages, exercise hubs, blog and help with real dates only', () => {
    const lastmod = listAllSitemapLastmodByPath()
    for (const value of Object.values(lastmod)) {
      expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    expect(lastmod['/help/coach']).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(Object.keys(lastmod).some((p) => p.startsWith('/blog/'))).toBe(true)
  })
})
