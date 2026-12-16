import { describe, expect, it } from 'vitest'

import {
  computeTemplateBodyIntensities,
  summarizeTemplateMuscles,
} from '@/lib/stats/template-muscle-summary'

const work = (n: number) => Array.from({ length: n }, () => ({ setType: 'normal' }))

describe('computeTemplateBodyIntensities', () => {
  it('retourne des zéros pour un modèle vide', () => {
    const result = computeTemplateBodyIntensities([])
    expect(Object.values(result).every((value) => value === 0)).toBe(true)
  })

  it('normalise sur le muscle le plus sollicité, pondéré par les séries', () => {
    const result = computeTemplateBodyIntensities([
      { muscleGroup: 'chest', sets: work(4) },
      { muscleGroup: 'back', sets: [...work(2), { setType: 'warmup' }] },
    ])
    expect(result.chest).toBe(1)
    expect(result.back).toBe(0.5)
    expect(result.legs).toBe(0)
  })

  it('compte un exercice sans série (EMOM) comme une série', () => {
    const result = computeTemplateBodyIntensities([{ muscleGroup: 'abs', sets: [] }])
    expect(result.abs).toBe(1)
  })
})

describe('summarizeTemplateMuscles', () => {
  it('regroupe et trie par séries de travail', () => {
    const result = summarizeTemplateMuscles([
      { muscleGroup: 'legs', sets: work(3) },
      { muscleGroup: 'chest', sets: work(1) },
      { muscleGroup: 'legs', sets: work(2) },
    ])
    expect(result.map((row) => row.muscleGroup)).toEqual(['legs', 'chest'])
    expect(result[0]).toMatchObject({ label: 'Jambes', exercises: 2, workingSets: 5 })
    expect(result[0]!.share).toBeCloseTo(5 / 6)
  })
})
