import { describe, expect, it } from 'vitest'

import {
  buildExerciseSeoMeta,
  exerciseCanonicalSlug,
  pickRelatedExercises,
} from '@/lib/seo/exercise-seo'
import type { PublicExerciseCatalogItem } from '@/lib/seo/public-exercise-catalog'

function item(overrides: Partial<PublicExerciseCatalogItem>): PublicExerciseCatalogItem {
  return {
    id: 'aaaaaaaa-0000-0000-0000-000000000000',
    name: 'Hip Thrust',
    nameFr: 'Pont fessier',
    muscleGroup: 'glutes',
    equipment: 'barbell',
    descriptionFr: null,
    coachingCues: null,
    demoFileId: null,
    demoPosterFileId: null,
    contentStatus: 'partial',
    catalogSlug: 'pont-fessier',
    ...overrides,
  }
}

describe('exerciseCanonicalSlug', () => {
  it('points a suffixed homonym to the base slug', () => {
    expect(exerciseCanonicalSlug(item({ catalogSlug: 'pont-fessier-555e775e' }), 'pont-fessier-555e775e')).toBe(
      'pont-fessier',
    )
  })

  it('keeps the current slug of the base page and of a resolved legacy URL', () => {
    expect(exerciseCanonicalSlug(item({}), 'pont-fessier')).toBe('pont-fessier')
    expect(exerciseCanonicalSlug(item({}), 'hip-thrust')).toBe('pont-fessier')
  })

  it('does not treat a longer distinct name as a homonym', () => {
    expect(
      exerciseCanonicalSlug(item({ nameFr: 'Pont fessier', catalogSlug: 'pont-fessier-unilateral' }), 'x'),
    ).toBe('pont-fessier-unilateral')
  })
})

describe('buildExerciseSeoMeta', () => {
  const coaching = {
    summary: 'Extension de hanche chargée qui isole les fessiers. Idéal en fin de séance.',
    setup: 'Haut du dos sur un banc.',
    execution: 'Pousser les hanches vers le plafond.',
    mistakes: ['Cambrer le bas du dos'],
  }

  it('announces only the content the page really has, under 60 characters with the suffix', () => {
    const meta = buildExerciseSeoMeta({
      name: 'Pont fessier',
      groupLabel: 'Fessiers',
      equipmentLabel: 'Barre',
      descriptionFr: null,
      coaching,
    })

    expect(meta.title).toBe('Pont fessier : exécution et erreurs à éviter')
    expect(`${meta.title} — RCoach`.length).toBeLessThanOrEqual(60)
    expect(meta.description).toBe(
      'Pont fessier (fessiers, barre) : Extension de hanche chargée qui isole les fessiers.',
    )
    expect(meta.indexable).toBe(true)

    expect(
      buildExerciseSeoMeta({
        name: 'Pont fessier',
        groupLabel: 'Fessiers',
        equipmentLabel: null,
        descriptionFr: null,
        coaching: { execution: 'Pousser.' },
      }).title,
    ).toBe('Pont fessier : bien l’exécuter')
  })

  it('falls back to a shorter title for long names', () => {
    const meta = buildExerciseSeoMeta({
      name: 'Auto-massage de la bandelette ilio-tibiale au rouleau',
      groupLabel: 'Jambes',
      equipmentLabel: 'Élastique',
      descriptionFr: null,
      coaching,
    })
    expect(meta.title.length).toBeLessThanOrEqual(51)
  })

  it('prefers a long enough editorial description and caps it at 160 characters', () => {
    const long = `${'Description éditoriale détaillée. '.repeat(8)}`.trim()
    const meta = buildExerciseSeoMeta({
      name: 'Squat',
      groupLabel: 'Jambes',
      equipmentLabel: 'Barre',
      descriptionFr: long,
      coaching: null,
    })
    expect(meta.description.length).toBeLessThanOrEqual(160)
    expect(meta.description.startsWith('Description éditoriale détaillée.')).toBe(true)
    expect(meta.description.endsWith('…')).toBe(true)
  })

  it('marks a sheet without description nor coaching as not indexable', () => {
    const meta = buildExerciseSeoMeta({
      name: 'Squat',
      groupLabel: 'Jambes',
      equipmentLabel: 'Barre',
      descriptionFr: null,
      coaching: null,
    })
    expect(meta.indexable).toBe(false)
    expect(meta.title).toBe('Squat (jambes)')
    expect(meta.description).toBe('Fiche exercice Squat (jambes, barre) dans le catalogue RCoach.')
  })
})

describe('pickRelatedExercises', () => {
  const current = item({ id: '1', equipment: 'barbell' })
  const group = [
    current,
    item({ id: '2', nameFr: 'Pont fessier', catalogSlug: 'pont-fessier-22222222' }),
    item({ id: '3', nameFr: 'Kickback', catalogSlug: 'kickback', equipment: 'cable' }),
    item({ id: '4', nameFr: 'Hip thrust barre', catalogSlug: 'hip-thrust-barre', equipment: 'barbell' }),
    item({ id: '5', nameFr: 'Abduction', catalogSlug: 'abduction', equipment: 'machine' }),
  ]

  it('excludes the sheet and its homonyms, same equipment first', () => {
    expect(pickRelatedExercises(current, group).map((entry) => entry.id)).toEqual(['4', '3', '5'])
    expect(pickRelatedExercises(current, group, 1).map((entry) => entry.id)).toEqual(['4'])
  })
})
