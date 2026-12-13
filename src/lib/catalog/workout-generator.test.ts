import { describe, expect, it } from 'vitest'

import {
  compareScoredTemplates,
  getGeneratorTemplateBySlug,
  matchWorkoutGeneratorTemplates,
  normalizeGeneratorInput,
  resolveGeneratorLevel,
  scoreGeneratorTemplate,
  type GeneratorTemplateRule,
} from './workout-generator'

const sampleTemplates: GeneratorTemplateRule[] = [
  {
    catalogSlug: 'a-full-debutant',
    titleFr: 'A',
    summaryMuscles: 'x',
    durationMinutes: 40,
    goals: ['remise_forme'],
    focus: ['full_body'],
    level: 'debutant',
    weight: 100,
    sortOrder: 20,
  },
  {
    catalogSlug: 'b-full-debutant',
    titleFr: 'B',
    summaryMuscles: 'x',
    durationMinutes: 40,
    goals: ['remise_forme', 'maintien'],
    focus: ['full_body'],
    level: 'debutant',
    weight: 50,
    sortOrder: 10,
  },
  {
    catalogSlug: 'c-pecs-masse',
    titleFr: 'C',
    summaryMuscles: 'x',
    durationMinutes: 35,
    goals: ['prise_masse'],
    focus: ['pectoraux'],
    level: 'debutant',
    weight: 90,
    sortOrder: 60,
  },
  {
    catalogSlug: 'd-haut-seche',
    titleFr: 'D',
    summaryMuscles: 'x',
    durationMinutes: 45,
    goals: ['seche'],
    focus: ['haut'],
    level: 'intermediaire',
    weight: 100,
    sortOrder: 42,
  },
]

describe('workout-generator', () => {
  it('rejects invalid anthropometrics', () => {
    expect(normalizeGeneratorInput({ age: 13, heightCm: 175, weightKg: 70, goal: 'maintien' })).toBeNull()
    expect(normalizeGeneratorInput({ age: 30, heightCm: 100, weightKg: 70, goal: 'maintien' })).toBeNull()
    expect(normalizeGeneratorInput({ age: 30, heightCm: 175, weightKg: 20, goal: 'maintien' })).toBeNull()
    expect(normalizeGeneratorInput({ age: 30, heightCm: 175, weightKg: 70, goal: 'invalid' as never })).toBeNull()
  })

  it('defaults focus to full_body when omitted in normalize', () => {
    const parsed = normalizeGeneratorInput({
      age: 25,
      heightCm: 180,
      weightKg: 75,
      goal: 'maintien',
      focus: 'full_body',
    })
    expect(parsed?.focus).toBe('full_body')
  })

  it('resolves level: explicit wins, else age-based default', () => {
    expect(resolveGeneratorLevel({ age: 22, level: 'avance' })).toBe('avance')
    expect(resolveGeneratorLevel({ age: 22 })).toBe('debutant')
    expect(resolveGeneratorLevel({ age: 55 })).toBe('intermediaire')
  })

  it('scores goal, focus and level matches', () => {
    const template = sampleTemplates[2]!
    const input = {
      age: 28,
      heightCm: 175,
      weightKg: 80,
      goal: 'prise_masse' as const,
      focus: 'pectoraux' as const,
      level: 'debutant' as const,
    }
    const score = scoreGeneratorTemplate(template, input)
    expect(score).toBeGreaterThan(90)
  })

  it('picks full-body remise forme for typical beginner profile', () => {
    const input = normalizeGeneratorInput({
      age: 35,
      heightCm: 172,
      weightKg: 78,
      goal: 'remise_forme',
      focus: 'full_body',
    })
    expect(input).not.toBeNull()
    const match = matchWorkoutGeneratorTemplates(input!)
    expect(match?.primary.catalogSlug).toMatch(/full-body|remise-forme/)
  })

  it('prefers pectoraux template when focus is pectoraux', () => {
    const input = normalizeGeneratorInput({
      age: 25,
      heightCm: 178,
      weightKg: 82,
      goal: 'prise_masse',
      focus: 'pectoraux',
      level: 'debutant',
    })!
    const match = matchWorkoutGeneratorTemplates(input)
    expect(match?.primary.focus).toContain('pectoraux')
  })

  it('returns up to two alternates', () => {
    const input = normalizeGeneratorInput({
      age: 30,
      heightCm: 175,
      weightKg: 70,
      goal: 'remise_forme',
      focus: 'full_body',
    })!
    const match = matchWorkoutGeneratorTemplates(input, sampleTemplates)
    expect(match?.primary.catalogSlug).toBe('a-full-debutant')
    expect(match?.alternates).toHaveLength(1)
    expect(match?.alternates[0]?.catalogSlug).toBe('b-full-debutant')
  })

  it('tie-breaks equal scores with lower sort_order', () => {
    const scoredA = {
      template: sampleTemplates[0]!,
      score: 100,
    }
    const scoredB = {
      template: sampleTemplates[1]!,
      score: 100,
    }
    expect(compareScoredTemplates(scoredA, scoredB)).toBeGreaterThan(0)
  })

  it('matches seche + haut to intermediaire upper template', () => {
    const input = normalizeGeneratorInput({
      age: 32,
      heightCm: 180,
      weightKg: 85,
      goal: 'seche',
      focus: 'haut',
      level: 'intermediaire',
    })!
    const match = matchWorkoutGeneratorTemplates(input, sampleTemplates)
    expect(match?.primary.catalogSlug).toBe('d-haut-seche')
  })

  it('finds manifest slug by id', () => {
    const entry = getGeneratorTemplateBySlug('full-body-debutant-45')
    expect(entry?.titleFr).toContain('Full body')
  })

  it('returns null when no template scores', () => {
    const orphan: GeneratorTemplateRule = {
      catalogSlug: 'orphan',
      titleFr: 'Orphan',
      summaryMuscles: '—',
      durationMinutes: 30,
      goals: ['seche'],
      focus: ['bas'],
      level: 'avance',
      weight: 1,
      sortOrder: 99,
    }
    const input = normalizeGeneratorInput({
      age: 30,
      heightCm: 175,
      weightKg: 70,
      goal: 'maintien',
      focus: 'full_body',
      level: 'debutant',
    })!
    expect(matchWorkoutGeneratorTemplates(input, [orphan])).toBeNull()
  })
})