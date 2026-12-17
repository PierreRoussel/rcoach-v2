import { describe, expect, it } from 'vitest'

import { summarizeDistribution, summarizeTrend } from './chart-summary'

const NBSP = '\u00a0'

describe('summarizeTrend', () => {
  it('décrit début, fin, évolution et extrêmes', () => {
    expect(
      summarizeTrend({
        title: 'Poids',
        unit: 'kg',
        points: [
          { label: '1 déc.', value: 82.4 },
          { label: '10 déc.', value: 83 },
          { label: '18 déc.', value: 80.1 },
        ],
      }),
    ).toBe(
      `Poids : 3 points, de 82,4${NBSP}kg (1 déc.) à 80,1${NBSP}kg (18 déc.), évolution −2,3${NBSP}kg. ` +
        `Minimum 80,1${NBSP}kg, maximum 83${NBSP}kg.`,
    )
  })

  it('gère un point unique, une série stable et l’absence de données', () => {
    expect(summarizeTrend({ title: 'Tour de taille', unit: 'cm', points: [{ label: 'hier', value: 80 }] })).toBe(
      `Tour de taille : 80${NBSP}cm (hier).`,
    )
    expect(
      summarizeTrend({
        title: 'Volume',
        points: [
          { label: 'S1', value: 1000 },
          { label: 'S2', value: 1000 },
        ],
      }),
    ).toContain('évolution stable')
    expect(summarizeTrend({ title: 'Volume', points: [] })).toBe('Volume : aucune donnée.')
  })

  it('ignore les valeurs non finies', () => {
    expect(
      summarizeTrend({ title: '1RM', unit: 'kg', points: [{ label: 'a', value: Number.NaN }, { label: 'b', value: 100 }] }),
    ).toBe(`1RM : 100${NBSP}kg (b).`)
  })
})

describe('summarizeDistribution', () => {
  it('trie par valeur décroissante et ignore les zéros', () => {
    expect(
      summarizeDistribution({
        title: 'Zones travaillées',
        unit: '%',
        items: [
          { label: 'Dos', value: 30 },
          { label: 'Jambes', value: 0 },
          { label: 'Pectoraux', value: 70 },
        ],
      }),
    ).toBe(`Zones travaillées : Pectoraux 70${NBSP}%, Dos 30${NBSP}%.`)
  })

  it('tronque au-delà de la limite', () => {
    const items = ['A', 'B', 'C', 'D'].map((label, index) => ({ label, value: 10 - index }))
    expect(summarizeDistribution({ title: 'T', items, limit: 2 })).toBe('T : A 10, B 9 et 2 autres.')
  })

  it('signale l’absence de données', () => {
    expect(summarizeDistribution({ title: 'T', items: [{ label: 'A', value: 0 }] })).toBe('T : aucune donnée.')
  })
})
