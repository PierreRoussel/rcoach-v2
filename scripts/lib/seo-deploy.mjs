import { listPublicPrerenderPaths } from './public-routes.mjs'

/** Cloudflare Pages : include + exclude combinés ≤ 100 (Error 8000057). */
export const CLOUDFLARE_ROUTES_MAX_RULES = 100

const STATIC_ASSET_EXCLUDES = [
  '/.well-known/*',
  '/assets/*',
  '/marketing/*',
  '/sitemap.xml',
  '/robots.txt',
  '/llms.txt',
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
  '/logo.png',
  '/logo.svg',
  '/logo-light.svg',
  '/favicon.svg',
  '/pwa-192.png',
  '/pwa-512.png',
  '/pwa-maskable-512.png',
  '/icons.svg',
  '/og-share-default.svg',
  '/badges/*',
  '/onboarding/*',
  '/exercise-fallbacks/*',
  '/manifest.webmanifest',
  '/sw.js',
  '/workbox-*.js',
]

/**
 * Préfixes où les pages SEO sont prérendues en sous-chemins.
 * Un seul exclude wildcard couvre tous les enfants (limite CF 100 règles).
 */
export const PRERENDER_DIR_WILDCARDS = [
  '/blog/*',
  '/outils/*',
  '/exercices/*',
  '/modeles-seance/*',
  '/legal/*',
]

function xmlEscape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

export function buildSitemapXml(siteUrl, paths = listPublicPrerenderPaths()) {
  const baseUrl = siteUrl.replace(/\/$/, '')
  const urls = paths.map((pathname) => {
    const loc = pathname === '/' ? baseUrl : `${baseUrl}${pathname}`
    const changefreq = pathname.startsWith('/blog/')
      ? 'monthly'
      : pathname === '/'
        ? 'weekly'
        : pathname.startsWith('/exercices')
          ? 'weekly'
          : 'monthly'
    const priority = pathname === '/'
      ? '1.0'
      : pathname === '/exercices'
        ? '0.85'
        : pathname.startsWith('/exercices/')
          ? '0.75'
          : pathname.startsWith('/blog')
            ? '0.7'
            : '0.8'

    return `  <url>
    <loc>${xmlEscape(loc)}</loc>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`
  })

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`
}

export function isCoveredByPrerenderWildcard(routePath) {
  return PRERENDER_DIR_WILDCARDS.some((pattern) => {
    const prefix = pattern.slice(0, -1) // '/blog/'
    return routePath.startsWith(prefix)
  })
}

/** Hub `/blog` a aussi `/blog/*` — CF refuse `/blog/` (overlap Error 8000057). */
export function isPrerenderWildcardHub(routePath) {
  const normalized = routePath.replace(/\/$/, '')
  return PRERENDER_DIR_WILDCARDS.includes(`${normalized}/*`)
}

function prerenderPathExcludes(paths) {
  const excludes = [...PRERENDER_DIR_WILDCARDS]

  for (const routePath of paths) {
    if (routePath === '/') {
      continue
    }
    if (isCoveredByPrerenderWildcard(routePath)) {
      continue
    }

    excludes.push(routePath)
    // Trailing slash + sibling `/*` = règles qui se chevauchent côté Cloudflare.
    if (!routePath.endsWith('/') && !isPrerenderWildcardHub(routePath)) {
      excludes.push(`${routePath}/`)
    }
  }

  return excludes
}

export function buildCloudflareRoutesJson(paths = listPublicPrerenderPaths()) {
  const include = ['/*']
  const exclude = [
    ...STATIC_ASSET_EXCLUDES,
    ...prerenderPathExcludes(paths),
  ]
  const ruleCount = include.length + exclude.length

  if (ruleCount > CLOUDFLARE_ROUTES_MAX_RULES) {
    throw new Error(
      `Cloudflare _routes.json has ${ruleCount} rules (max ${CLOUDFLARE_ROUTES_MAX_RULES}). ` +
        'Collapse nested prerender paths into directory wildcards.',
    )
  }

  return {
    version: 1,
    include,
    exclude,
  }
}
