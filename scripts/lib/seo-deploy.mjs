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
  '/llms-full.txt',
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
  '/og-share-default.png',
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
  '/help/*',
]

/**
 * Fichier HTML prérendu d'une route, relatif à `dist/`.
 *
 * `/tarifs` → `tarifs.html` (et non `tarifs/index.html`) : Cloudflare Pages sert
 * `X.html` à l'adresse `/X` en 200 et redirige `/X/` vers `/X`, alors qu'avec
 * `X/index.html` il redirige `/X` vers `/X/` (308). Canonical, sitemap, og:url et
 * liens internes visent `/X` : l'URL servie doit être celle-là, sans redirection.
 * Un hub et ses enfants cohabitent (`blog.html` + `blog/<slug>.html`).
 */
export function prerenderOutputRelativePath(routePath) {
  const normalized = routePath.replace(/^\/+/, '').replace(/\/+$/, '')
  return normalized === '' ? 'index.html' : `${normalized}.html`
}

function xmlEscape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

/**
 * `lastmodByPath` : date ISO (AAAA-MM-JJ) par chemin. Uniquement des dates
 * réelles (publication / mise à jour) — pas la date du build, que Google ignore.
 */
export function buildSitemapXml(siteUrl, paths = listPublicPrerenderPaths(), lastmodByPath = {}) {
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

    const lastmod = lastmodByPath[pathname]
    const lastmodLine = lastmod ? `\n    <lastmod>${xmlEscape(lastmod)}</lastmod>` : ''

    return `  <url>
    <loc>${xmlEscape(loc)}</loc>${lastmodLine}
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

/**
 * Garde-fou du prérendu : une page publique sans H1 unique, ou dont le canonical ne
 * pointe pas sur elle-même, est mal comprise ou dédupliquée par les moteurs.
 * Retourne la liste des problèmes (vide = OK).
 */
export function checkPrerenderedHtml(routePath, html) {
  const problems = []
  const canonicals = [...html.matchAll(/<link\b[^>]*\brel="canonical"[^>]*>/g)].map(
    (match) => /\bhref="([^"]*)"/.exec(match[0])?.[1] ?? '',
  )

  if (canonicals.length !== 1) {
    problems.push(`expected exactly 1 canonical, found ${canonicals.length}`)
  } else {
    let pathname = ''
    try {
      pathname = new URL(canonicals[0]).pathname
    } catch {
      pathname = canonicals[0]
    }
    const normalize = (value) => (value.length > 1 ? value.replace(/\/$/, '') : value)
    if (normalize(pathname) !== normalize(routePath)) {
      problems.push(`canonical points to "${canonicals[0]}"`)
    } else if (pathname.length > 1 && pathname.endsWith('/')) {
      // `/x/` est redirigé vers `/x` (page servie depuis `x.html`).
      problems.push(`canonical "${canonicals[0]}" has a trailing slash`)
    }
  }

  const h1Count = (html.match(/<h1[\s>]/g) ?? []).length
  if (h1Count === 0) {
    problems.push('no <h1>')
  } else if (h1Count > 1) {
    problems.push(`expected exactly 1 <h1>, found ${h1Count}`)
  }

  const head = /<head[\s>][\s\S]*?<\/head>/.exec(html)?.[0] ?? ''
  const titles = head.match(/<title[\s>]/g) ?? []
  if (titles.length !== 1) {
    problems.push(`expected exactly 1 <title>, found ${titles.length}`)
  }

  const descriptions = html.match(/<meta\b[^>]*\bname="description"[^>]*>/g) ?? []
  if (descriptions.length !== 1) {
    problems.push(`expected exactly 1 meta description, found ${descriptions.length}`)
  }

  // Ressource figée avec l'origine du serveur de prérendu : injoignable en production.
  const localUrls = html.match(/\b(?:href|src)="https?:\/\/(?:127\.0\.0\.1|localhost)[:/][^"]*"/g) ?? []
  if (localUrls.length > 0) {
    problems.push(`${localUrls.length} local URL(s), e.g. ${localUrls[0]}`)
  }

  return problems
}

/** Page marquée `noindex` (meta robots) : servie, mais hors sitemap. */
export function isNoIndexHtml(html) {
  const head = /<head[\s>][\s\S]*?<\/head>/.exec(html)?.[0] ?? html
  return [...head.matchAll(/<meta\b[^>]*\bname="robots"[^>]*>/g)].some((match) =>
    /\bcontent="[^"]*\bnoindex\b/i.test(match[0]),
  )
}

/** Retire du sitemap les URL qui n’ont pas pu être prérendues (page absente côté app). */
export function removeSitemapPaths(sitemapXml, siteUrl, paths) {
  const baseUrl = siteUrl.replace(/\/$/, '')
  const locs = new Set(paths.map((pathname) => xmlEscape(`${baseUrl}${pathname}`)))
  return sitemapXml.replace(/  <url>\n    <loc>([^<]*)<\/loc>[\s\S]*?<\/url>\n/g, (block, loc) =>
    locs.has(loc) ? '' : block,
  )
}

const LLMS_BLOG_HEADING = '## Blog articles'

/**
 * Régénère la section « Blog articles » de llms.txt depuis les MDX, pour qu’elle
 * ne dérive plus du sitemap. Le reste du fichier (public/llms.txt) est conservé.
 */
export function buildLlmsTxt(baseText, siteUrl, posts) {
  const baseUrl = siteUrl.replace(/\/$/, '')
  const lines = [...posts]
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)) || a.slug.localeCompare(b.slug))
    // Format llms.txt : `- [titre](url): notes` (liens Markdown lus par les agents).
    .map((post) => `- [${post.title}](${baseUrl}/blog/${post.slug}): ${post.description}`)
  const section = `${LLMS_BLOG_HEADING}\n\n${lines.join('\n')}\n`

  const normalized = baseText.replace(/\r\n/g, '\n')
  const start = normalized.indexOf(LLMS_BLOG_HEADING)
  if (start === -1) {
    return `${normalized.trimEnd()}\n\n${section}`
  }

  const nextHeading = normalized.indexOf('\n## ', start + LLMS_BLOG_HEADING.length)
  const tail = nextHeading === -1 ? '' : `\n${normalized.slice(nextHeading + 1)}`
  return `${normalized.slice(0, start)}${section}${tail}`
}

/** Tableau JSX d'un MDX (`<tr><th>…</th></tr>`) → tableau Markdown. */
function htmlTableToMarkdown(table) {
  const rows = [...table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1].matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map((cell) =>
      cell[1].replace(/<[^>]+>/g, '').replace(/\|/g, '\\|').trim(),
    ),
  )
  if (rows.length === 0) {
    return ''
  }
  const line = (cells) => `| ${cells.join(' | ')} |`
  return [line(rows[0]), line(rows[0].map(() => '---')), ...rows.slice(1).map(line)].join('\n')
}

/**
 * Corps d'un MDX en Markdown lisible hors du site : sans le bloc `meta`, sans
 * imports/exports ni composants JSX (captures d'écran).
 */
export function mdxBodyToMarkdown(mdxSource) {
  const withoutMeta = mdxSource
    .replace(/\r\n/g, '\n')
    .replace(/^export const meta = \{[\s\S]*?\n\}\s*/m, '')
    .replace(/<table>[\s\S]*?<\/table>/g, htmlTableToMarkdown)
  return withoutMeta
    .split('\n')
    .filter((line) => !/^\s*(import|export)\s/.test(line) && !/^\s*<[A-Za-z/][^>]*>\s*$/.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * `llms-full.txt` : le résumé `llms.txt` suivi du texte intégral des articles
 * (Markdown) et de leurs FAQ, pour les moteurs génératifs qui le lisent.
 */
export function buildLlmsFullTxt(llmsText, siteUrl, posts) {
  const baseUrl = siteUrl.replace(/\/$/, '')
  const articles = [...posts]
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)) || a.slug.localeCompare(b.slug))
    .map((post) => {
      const header = [
        `## ${post.title}`,
        '',
        `URL: ${baseUrl}/blog/${post.slug}`,
        `Published: ${post.publishedAt}${post.updatedAt ? ` · Updated: ${post.updatedAt}` : ''}`,
        '',
        `> ${post.description}`,
      ].join('\n')
      const faq = (post.faq ?? []).length
        ? `\n\n### FAQ\n\n${post.faq.map((item) => `**${item.question}**\n${item.answer}`).join('\n\n')}`
        : ''
      // Titres du corps décalés d'un niveau : chaque article reste une section `##`.
      const body = post.body.trim().replace(/^(#{1,5})\s/gm, '#$1 ')
      return `${header}\n\n${body}${faq}`
    })

  return `${llmsText.trimEnd()}\n\n# Full text of blog articles (French)\n\n${articles.join('\n\n---\n\n')}\n`
}

/** Section `llms.txt` de chaque centre d'aide (titre unique = remplacement idempotent). */
export const LLMS_HELP_SECTIONS = {
  coach: {
    heading: '## Coach help center',
    intro: 'Step-by-step guides (French) for the RCoach coach workspace',
  },
  athlete: {
    heading: '## Athlete help center',
    intro: 'Step-by-step guides (French) for the RCoach athlete app (nutrition diary, workouts, Wear OS, coach)',
  },
}

/**
 * Ajoute (ou remplace) la section « <public> help center » de llms.txt, générée
 * depuis les pages `src/content/help/<audience>/*.mdx` (coach par défaut).
 */
export function appendLlmsHelpSection(text, siteUrl, articles, audience = 'coach') {
  if (articles.length === 0) return text
  const { heading, intro } = LLMS_HELP_SECTIONS[audience]
  const baseUrl = siteUrl.replace(/\/$/, '')
  const lines = articles.map(
    (article) => `- [${article.title}](${baseUrl}${article.path}): ${article.description}`,
  )
  const section = `${heading}\n\n${intro}: ${baseUrl}/help/${audience}\n\n${lines.join('\n')}\n`

  const normalized = text.replace(/\r\n/g, '\n')
  const start = normalized.indexOf(heading)
  if (start === -1) {
    return `${normalized.trimEnd()}\n\n${section}`
  }
  const nextHeading = normalized.indexOf('\n## ', start + heading.length)
  const tail = nextHeading === -1 ? '' : `\n${normalized.slice(nextHeading + 1)}`
  return `${normalized.slice(0, start)}${section}${tail}`
}

/**
 * Texte intégral des pages d'aide pour `llms-full.txt` (après les articles de
 * blog) : chaque page est une section `##`, ses titres décalés d'un niveau.
 */
export function appendLlmsFullHelpText(llmsFullText, siteUrl, articles) {
  if (articles.length === 0) return llmsFullText
  const baseUrl = siteUrl.replace(/\/$/, '')
  const pages = articles.map((article) => {
    const body = mdxBodyToMarkdown(article.source).replace(/^(#{1,5})\s/gm, '#$1 ')
    return [
      `## ${article.title}`,
      '',
      `URL: ${baseUrl}${article.path}`,
      `Updated: ${article.updatedAt}`,
      '',
      `> ${article.description}`,
      '',
      body,
    ].join('\n')
  })
  return `${llmsFullText.trimEnd()}\n\n# Full text of help center pages (French)\n\n${pages.join('\n\n---\n\n')}\n`
}

/** Titre (unique) de la section des calculateurs dans `llms-full.txt`. */
export const LLMS_FULL_CALCULATORS_HEADING = '# Free calculators: formulas and method (French)'

/**
 * Ajoute (ou remplace, si le prérendu est relancé) la section des calculateurs
 * `/outils/*` de `llms-full.txt` : formule, exemple chiffré, limites et sources
 * tels qu'affichés sur la page prérendue, puis la FAQ de la page.
 */
export function appendLlmsFullCalculatorText(llmsFullText, siteUrl, pages) {
  const normalized = llmsFullText.replace(/\r\n/g, '\n')
  const start = normalized.indexOf(LLMS_FULL_CALCULATORS_HEADING)
  let base = normalized
  if (start !== -1) {
    const next = normalized.indexOf('\n# ', start + LLMS_FULL_CALCULATORS_HEADING.length)
    base = `${normalized.slice(0, start).trimEnd()}${next === -1 ? '' : `\n\n${normalized.slice(next + 1)}`}`
  }
  if (pages.length === 0) return base.endsWith('\n') ? base : `${base}\n`

  const baseUrl = siteUrl.replace(/\/$/, '')
  const sections = [...pages]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((page) => {
      const faq = (page.faq ?? []).length
        ? `\n\n### FAQ\n\n${page.faq.map((item) => `**${item.question}**\n${item.answer}`).join('\n\n')}`
        : ''
      return [
        `## ${page.title}`,
        '',
        `URL: ${baseUrl}${page.path}`,
        '',
        `> ${page.description}`,
        '',
        page.markdown.trim(),
      ].join('\n') + faq
    })
  return `${base.trimEnd()}\n\n${LLMS_FULL_CALCULATORS_HEADING}\n\n${sections.join('\n\n---\n\n')}\n`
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
