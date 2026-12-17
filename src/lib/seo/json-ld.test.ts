import { describe, expect, it } from 'vitest'

import { blogPostingJsonLd } from '@/lib/seo/json-ld'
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
