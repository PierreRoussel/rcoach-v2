import { describe, expect, it } from 'vitest'

import {
  aboutPageJsonLd,
  blogPostingJsonLd,
  calculatorWebApplicationJsonLd,
  exercisePlanJsonLd,
  frenchDateToIso,
  howToJsonLd,
} from '@/lib/seo/json-ld'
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

describe('exercisePlanJsonLd', () => {
  const base = {
    name: 'Rowing barre',
    description: 'Tirage horizontal.',
    path: '/exercices/dos/rowing-barre',
    muscleLabel: 'Dos',
  }

  it('uses an activity type, the muscle group as anatomy and no invented property', () => {
    const data = exercisePlanJsonLd({ ...base, muscleGroup: 'back' })
    expect(data.exerciseType).toBe('Musculation')
    expect(data.associatedAnatomy).toEqual({ '@type': 'AnatomicalStructure', name: 'Dos' })
    expect(data.url).toBe(absoluteUrl('/exercices/dos/rowing-barre'))
    expect(data.inLanguage).toBe('fr')
    // `equipment` n'existe pas dans schema.org : le matériel va dans le HowTo.
    expect(data).not.toHaveProperty('equipment')
  })

  it('has no anatomy for cardio and full body', () => {
    const cardio = exercisePlanJsonLd({ ...base, muscleGroup: 'cardio', muscleLabel: 'Cardio' })
    expect(cardio.exerciseType).toBe('Cardio')
    expect(cardio).not.toHaveProperty('associatedAnatomy')
    expect(exercisePlanJsonLd({ ...base, muscleGroup: 'full_body', muscleLabel: 'Corps entier' })).not.toHaveProperty(
      'associatedAnatomy',
    )
  })
})

describe('howToJsonLd', () => {
  const howto = {
    id: 'x',
    name: 'Rowing barre',
    description: 'Tirage horizontal.',
    steps: [
      { name: 'Mise en place', text: 'Buste penché.' },
      { name: 'Exécution', text: 'Tirez.' },
    ],
  }

  it('stays unchanged without extras', () => {
    const data = howToJsonLd(howto)
    expect(data).not.toHaveProperty('url')
    expect(data).not.toHaveProperty('tool')
    expect(data.step).toHaveLength(2)
  })

  it('adds url, tools and tips after the numbered steps', () => {
    const data = howToJsonLd(howto, {
      path: '/exercices/dos/rowing-barre',
      tools: ['Barre'],
      tips: ['Dos plat'],
    })
    expect(data.url).toBe(absoluteUrl('/exercices/dos/rowing-barre'))
    expect(data.tool).toEqual([{ '@type': 'HowToTool', name: 'Barre' }])
    expect(data.step).toEqual([
      { '@type': 'HowToStep', position: 1, name: 'Mise en place', text: 'Buste penché.' },
      { '@type': 'HowToStep', position: 2, name: 'Exécution', text: 'Tirez.' },
      { '@type': 'HowToTip', text: 'Dos plat' },
    ])
  })
})

describe('calculatorWebApplicationJsonLd', () => {
  it('describes a free web calculator usable without an account', () => {
    const data = calculatorWebApplicationJsonLd({
      name: 'Calculateur DEJ / TDEE',
      description: 'Dépense énergétique journalière.',
      path: '/outils/dej',
    })
    expect(data['@type']).toBe('WebApplication')
    expect(data.url).toBe(absoluteUrl('/outils/dej'))
    expect(data.isAccessibleForFree).toBe(true)
    expect(data.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'EUR' })
    expect(data.inLanguage).toBe('fr')
  })
})
