import { describe, expect, it } from 'vitest'

import { aboutPageJsonLd, blogPostingJsonLd, frenchDateToIso } from '@/lib/seo/json-ld'
import { SITE_DEFAULT_OG_IMAGE, absoluteUrl } from '@/lib/seo/site'

describe('blogPostingJsonLd', () => {
  const base = {
    title: 'Volume d’entraînement',
    description: 'Combien de séries pour progresser.',
    slug: 'volume-entrainement-musculation',
    publishedAt: '2026-07-07',
  }

  it('exposes url, dateModified and a raster image (never the SVG fallback)', () => {
    const data = blogPostingJsonLd(base)

    expect(data.url).toBe(absoluteUrl('/blog/volume-entrainement-musculation'))
    expect(data.mainEntityOfPage).toBe(data.url)
    expect(data.dateModified).toBe('2026-07-07')
    expect(data.image).toEqual([absoluteUrl(SITE_DEFAULT_OG_IMAGE)])
    expect(JSON.stringify(data)).not.toContain('.svg')
  })

  it('uses updatedAt as dateModified and lists the cover first', () => {
    const data = blogPostingJsonLd({
      ...base,
      updatedAt: '2026-12-01',
      coverImage: '/blog/covers/volume-entrainement-musculation.webp',
    })

    expect(data.datePublished).toBe('2026-07-07')
    expect(data.dateModified).toBe('2026-12-01')
    expect(data.image[0]).toBe(absoluteUrl('/blog/covers/volume-entrainement-musculation.webp'))
  })
})

describe('aboutPageJsonLd', () => {
  it('describes the organization with its public legal details', () => {
    const data = aboutPageJsonLd({ description: 'À propos.' })

    expect(data['@type']).toBe('AboutPage')
    expect(data.url).toBe(absoluteUrl('/about'))
    expect(data.mainEntity['@type']).toBe('Organization')
    expect(data.mainEntity.foundingDate).toBe('2022-07-27')
    expect(data.mainEntity.contactPoint.email).toMatch(/@/)
    expect(JSON.parse(JSON.stringify(data)).mainEntity['@context']).toBeUndefined()
  })
})

describe('frenchDateToIso', () => {
  it('converts a French long date and rejects unknown formats', () => {
    expect(frenchDateToIso('27 juillet 2022')).toBe('2022-07-27')
    expect(frenchDateToIso('1 février 2026')).toBe('2026-02-01')
    expect(frenchDateToIso('2022-07-27')).toBeNull()
  })
})
