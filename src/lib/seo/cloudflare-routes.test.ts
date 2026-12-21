import { describe, expect, it } from 'vitest'

import {
  listBlogPosts,
  listBlogSlugs,
  listPublicPrerenderPaths,
  listSitemapLastmodByPath,
} from '../../../scripts/lib/public-routes.mjs'
import {
  CLOUDFLARE_ROUTES_MAX_RULES,
  LLMS_FULL_CALCULATORS_HEADING,
  appendLlmsFullCalculatorText,
  PRERENDER_DIR_WILDCARDS,
  buildCloudflareRoutesJson,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildSitemapXml,
  checkPrerenderedHtml,
  isNoIndexHtml,
  prerenderOutputRelativePath,
  removeSitemapPaths,
  isCoveredByPrerenderWildcard,
  isPrerenderWildcardHub,
  mdxBodyToMarkdown,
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

describe('buildSitemapXml', () => {
  it('adds lastmod only for paths with a real date', () => {
    const xml = buildSitemapXml('https://rcoach.fr/', ['/', '/blog/foo'], {
      '/blog/foo': '2026-07-01',
    })

    expect(xml).toContain('<loc>https://rcoach.fr/blog/foo</loc>\n    <lastmod>2026-07-01</lastmod>')
    expect(xml.match(/<lastmod>/g)).toHaveLength(1)
    expect(xml).toContain('<loc>https://rcoach.fr</loc>\n    <changefreq>')
  })

  it('dates every blog article from its MDX meta', () => {
    const lastmod = listSitemapLastmodByPath()
    const slugs = listBlogSlugs()

    expect(slugs.length).toBeGreaterThan(0)
    for (const slug of slugs) {
      expect(lastmod[`/blog/${slug}`], slug).toMatch(/^\d{4}-\d{2}-\d{2}/)
    }
  })
})

describe('buildLlmsTxt', () => {
  const posts = [
    { slug: 'ancien', title: 'Ancien', description: 'Vieux.', publishedAt: '2026-01-01' },
    { slug: 'recent', title: 'Récent', description: 'Neuf.', publishedAt: '2026-09-01' },
  ]

  it('replaces the blog section and keeps the rest of the file', () => {
    const base = '# RCoach\n\n## Contact\n\n- Support\n\n## Blog articles\n\n- Périmé: https://rcoach.fr/blog/perime — x\n'
    const out = buildLlmsTxt(base, 'https://rcoach.fr/', posts)

    expect(out).toContain('## Contact\n\n- Support\n')
    expect(out).not.toContain('Périmé')
    expect(out.indexOf('/blog/recent')).toBeLessThan(out.indexOf('/blog/ancien'))
    expect(out).toContain('- [Récent](https://rcoach.fr/blog/recent): Neuf.')
  })

  it('keeps sections that follow the blog list and appends when the heading is missing', () => {
    const withTail = buildLlmsTxt('## Blog articles\n\n- x\n\n## Fin\n\nok\n', 'https://rcoach.fr', posts)
    expect(withTail).toMatch(/\/blog\/ancien\): Vieux\.\n\n## Fin\n\nok\n$/)

    const appended = buildLlmsTxt('# RCoach\n', 'https://rcoach.fr', posts)
    expect(appended).toMatch(/^# RCoach\n\n## Blog articles\n/)
  })

  it('lists every MDX article of the repo', () => {
    const out = buildLlmsTxt('# RCoach\n', 'https://rcoach.fr', listBlogPosts())
    for (const slug of listBlogSlugs()) {
      expect(out).toContain(`(https://rcoach.fr/blog/${slug}): `)
    }
  })
})

describe('checkPrerenderedHtml', () => {
  const page = (head: string, body = '<h1>Titre</h1>') =>
    `<html><head>${head}</head><body>${body}</body></html>`
  const description = '<title>Tarifs — RCoach</title><meta name="description" content="x">'

  it('accepts a page whose canonical points to itself', () => {
    const html = page(`${description}<link rel="canonical" href="https://rcoach.fr/tarifs">`)
    expect(checkPrerenderedHtml('/tarifs', html)).toEqual([])
    expect(
      checkPrerenderedHtml('/', page(`${description}<link rel="canonical" href="https://rcoach.fr/">`)),
    ).toEqual([])
  })

  it('rejects resources frozen with the local prerender server origin', () => {
    const html = page(
      `${description}<link rel="canonical" href="https://rcoach.fr/tarifs">` +
        '<link rel="modulepreload" href="http://127.0.0.1:4173/assets/route-a.js">' +
        '<link rel="modulepreload" href="http://127.0.0.1:4173/assets/route-b.js">',
    )
    expect(checkPrerenderedHtml('/tarifs', html)).toEqual([
      '2 local URL(s), e.g. href="http://127.0.0.1:4173/assets/route-a.js"',
    ])
    expect(
      checkPrerenderedHtml(
        '/tarifs',
        page(
          `${description}<link rel="canonical" href="https://rcoach.fr/tarifs">` +
            '<link rel="modulepreload" href="/assets/route-a.js">',
        ),
      ),
    ).toEqual([])
  })

  it('requires exactly one <title> in <head>', () => {
    const canonical = '<link rel="canonical" href="https://rcoach.fr/tarifs">'
    expect(
      checkPrerenderedHtml(
        '/tarifs',
        page(`${description}${canonical}<title data-default-title>RCoach — défaut</title>`),
      ),
    ).toEqual(['expected exactly 1 <title>, found 2'])
    expect(
      checkPrerenderedHtml('/tarifs', page(`<meta name="description" content="x">${canonical}`)),
    ).toEqual(['expected exactly 1 <title>, found 0'])
  })

  it('requires exactly one <h1>', () => {
    const head = `${description}<link rel="canonical" href="https://rcoach.fr/blog/x">`
    expect(checkPrerenderedHtml('/blog/x', page(head, '<h1>Titre</h1><h1 class="a">Doublon</h1>'))).toEqual([
      'expected exactly 1 <h1>, found 2',
    ])
  })

  it('flags a canonical with a trailing slash (redirected URL)', () => {
    const html = page(`${description}<link rel="canonical" href="https://rcoach.fr/tarifs/">`)
    expect(checkPrerenderedHtml('/tarifs', html)).toEqual([
      'canonical "https://rcoach.fr/tarifs/" has a trailing slash',
    ])
  })

  it('flags a canonical to another page, duplicates and a missing h1', () => {
    const home = '<link rel="canonical" href="https://rcoach.fr/">'
    expect(checkPrerenderedHtml('/tarifs', page(`${description}${home}`))[0]).toMatch(/canonical points to/)
    expect(
      checkPrerenderedHtml('/', page(`${description}${description}${home}${home}`, '<p>vide</p>')),
    ).toEqual([
      'expected exactly 1 canonical, found 2',
      'no <h1>',
      'expected exactly 1 <title>, found 2',
      'expected exactly 1 meta description, found 2',
    ])
  })
})

describe('isNoIndexHtml', () => {
  it('detects a robots noindex meta in <head> only', () => {
    expect(isNoIndexHtml('<html><head><meta name="robots" content="noindex, follow"></head></html>')).toBe(true)
    expect(isNoIndexHtml('<html><head><meta name="robots" content="index"></head></html>')).toBe(false)
    expect(isNoIndexHtml('<html><head></head><body>noindex</body></html>')).toBe(false)
  })
})

describe('prerenderOutputRelativePath', () => {
  it('writes route.html so Cloudflare Pages serves /route without a trailing-slash redirect', () => {
    expect(prerenderOutputRelativePath('/')).toBe('index.html')
    expect(prerenderOutputRelativePath('/tarifs')).toBe('tarifs.html')
    expect(prerenderOutputRelativePath('/tarifs/')).toBe('tarifs.html')
    expect(prerenderOutputRelativePath('/blog')).toBe('blog.html')
    // Page servie par Cloudflare Pages avec le statut 404 pour toute URL inconnue.
    expect(prerenderOutputRelativePath('/404')).toBe('404.html')
    expect(prerenderOutputRelativePath('/blog/volume-entrainement-musculation')).toBe(
      'blog/volume-entrainement-musculation.html',
    )
    expect(prerenderOutputRelativePath('/exercices/dos/tirage-vertical')).toBe(
      'exercices/dos/tirage-vertical.html',
    )
  })

  it('never produces a directory index that would trigger the /x → /x/ redirect', () => {
    for (const routePath of listPublicPrerenderPaths()) {
      const file = prerenderOutputRelativePath(routePath)
      if (routePath !== '/') {
        expect(file, routePath).not.toMatch(/(^|\/)index\.html$/)
      }
    }
  })
})

describe('removeSitemapPaths', () => {
  it('drops only the URLs that could not be prerendered', () => {
    const xml = buildSitemapXml('https://rcoach.fr', ['/', '/exercices/dos/a', '/exercices/dos/b'])
    const out = removeSitemapPaths(xml, 'https://rcoach.fr/', ['/exercices/dos/a'])

    expect(out).not.toContain('/exercices/dos/a<')
    expect(out).toContain('<loc>https://rcoach.fr/exercices/dos/b</loc>')
    expect(out).toContain('<loc>https://rcoach.fr</loc>')
    expect(out.match(/<url>/g)).toHaveLength(2)
  })
})

describe('llms-full.txt', () => {
  it('turns an MDX article into plain Markdown without meta nor JSX', () => {
    const source = `export const meta = {
  title: 'T',
}

**En bref :** texte.

<AppScreenshot shot={3} alt="x" />

## Section
`
    expect(mdxBodyToMarkdown(source)).toBe('**En bref :** texte.\n\n## Section')
  })

  it('turns JSX tables into Markdown tables', () => {
    const source = `<div className="overflow-x-auto">
<table>
  <thead>
    <tr><th>Levier</th><th>Exemple</th></tr>
  </thead>
  <tbody>
    <tr><td>Charge</td><td>60 kg | 62,5 kg</td></tr>
  </tbody>
</table>
</div>`
    expect(mdxBodyToMarkdown(source)).toBe(
      '| Levier | Exemple |\n| --- | --- |\n| Charge | 60 kg \\| 62,5 kg |',
    )
  })

  it('appends every article with its URL, FAQ and nested headings', () => {
    const out = buildLlmsFullTxt('# RCoach\n', 'https://rcoach.fr/', [
      {
        slug: 'a',
        title: 'Article A',
        description: 'Desc.',
        publishedAt: '2026-01-01',
        body: '## Partie\n\nTexte.',
        faq: [{ question: 'Q ?', answer: 'R.' }],
      },
    ])
    expect(out).toContain('## Article A\n\nURL: https://rcoach.fr/blog/a')
    expect(out).toContain('### Partie')
    expect(out).toContain('### FAQ\n\n**Q ?**\nR.')
  })

  it('covers the whole MDX corpus', () => {
    const posts = listBlogPosts()
    const out = buildLlmsFullTxt(
      '# RCoach\n',
      'https://rcoach.fr',
      posts.map((post) => ({ ...post, body: mdxBodyToMarkdown(post.source) })),
    )
    for (const post of posts) {
      expect(out).toContain(`URL: https://rcoach.fr/blog/${post.slug}`)
    }
    expect(out).not.toMatch(/<AppScreenshot|export const meta/)
  })
})

describe('llms-full.txt — calculators', () => {
  const pages = [
    {
      path: '/outils/dej',
      title: 'Dépense énergétique journalière',
      description: 'Calculez votre DEJ.',
      markdown: '### Exemple chiffré\n\n1. BMR = 1 698,75 kcal',
      faq: [{ question: 'DEJ et TDEE ?', answer: 'Oui.' }],
    },
    { path: '/outils/bmr', title: 'Métabolisme de base (BMR)', description: 'BMR.', markdown: 'Formule.' },
  ]

  it('appends each calculator (sorted by path) with its URL, method and FAQ', () => {
    const out = appendLlmsFullCalculatorText('# RCoach\n\n# Full text of blog articles (French)\n\nx\n', 'https://rcoach.fr/', pages)
    expect(out).toContain(`${LLMS_FULL_CALCULATORS_HEADING}\n\n## Métabolisme de base (BMR)\n\nURL: https://rcoach.fr/outils/bmr`)
    expect(out.indexOf('/outils/bmr')).toBeLessThan(out.indexOf('/outils/dej'))
    expect(out).toContain('### Exemple chiffré\n\n1. BMR = 1 698,75 kcal\n\n### FAQ\n\n**DEJ et TDEE ?**\nOui.')
    expect(out.startsWith('# RCoach\n\n# Full text of blog articles (French)\n\nx')).toBe(true)
  })

  it('replaces the section instead of duplicating it when the prerender runs again', () => {
    const once = appendLlmsFullCalculatorText('# RCoach\n', 'https://rcoach.fr', pages)
    const twice = appendLlmsFullCalculatorText(once, 'https://rcoach.fr', pages)
    expect(twice).toBe(once)
    const withTail = appendLlmsFullCalculatorText(`${once}\n# Full text of help center pages (French)\n\nh\n`, 'https://rcoach.fr', pages)
    expect(withTail.split(LLMS_FULL_CALCULATORS_HEADING)).toHaveLength(2)
    expect(withTail).toContain('# Full text of help center pages (French)\n\nh')
  })
})

describe('public/llms.txt', () => {
  it('states the current prices (billing constants)', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const { PREMIUM_ANNUAL_PRICE_CENTS, PREMIUM_MONTHLY_PRICE_CENTS } = await import(
      '@/lib/admin/subscription-mrr-cents'
    )
    const { COACH_PLANS } = await import('@/content/marketing/coach-landing')
    const llms = fs.readFileSync(path.resolve(__dirname, '../../../public/llms.txt'), 'utf8')
    const euros = (cents: number) =>
      Number.isInteger(cents / 100) ? `${cents / 100} €` : `${(cents / 100).toFixed(2).replace('.', ',')} €`
    const pro = COACH_PLANS.find((plan) => plan.id === 'pro')!

    expect(llms).toContain(`Premium: ${euros(PREMIUM_MONTHLY_PRICE_CENTS)} per month or ${euros(PREMIUM_ANNUAL_PRICE_CENTS)} per year`)
    expect(llms).toContain(`Pro: ${euros(pro.monthlyPriceCents)} per month or ${euros(pro.annualPriceCents)} per year`)
    expect(llms).toContain('https://rcoach.fr/llms-full.txt')
  })
})
