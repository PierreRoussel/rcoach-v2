import { describe, expect, it } from 'vitest'

import { slugifyFr } from '@/lib/seo/slugify-fr'
import {
  assignUniqueExerciseSlugs,
  exerciseSlugFr,
} from '@/lib/seo/exercise-slugs'
import {
  muscleGroupFromSlug,
  muscleGroupSlug,
} from '@/lib/seo/muscle-group-slugs'

describe('slugifyFr', () => {
  it('normalizes accents and punctuation', () => {
    expect(slugifyFr('Développé couché')).toBe('developpe-couche')
    expect(slugifyFr('  Élévation latérale  ')).toBe('elevation-laterale')
    expect(slugifyFr("Traction à la barre fixe")).toBe('traction-a-la-barre-fixe')
  })

  it('maps muscle groups to stable french slugs', () => {
    expect(muscleGroupSlug('chest')).toBe('pectoraux')
    expect(muscleGroupFromSlug('pectoraux')).toBe('chest')
    expect(muscleGroupFromSlug('inconnu')).toBeNull()
  })

  it('builds exercise slugs from french names', () => {
    expect(
      exerciseSlugFr({ name: 'Bench Press', name_fr: 'Développé couché' }),
    ).toBe('developpe-couche')
  })

  it('deduplicates colliding slugs with id suffix', () => {
    const rows = assignUniqueExerciseSlugs([
      {
        id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        name: 'Row A',
        name_fr: 'Traction',
        muscle_group: 'back',
      },
      {
        id: 'ffffffff-bbbb-cccc-dddd-eeeeeeeeeeee',
        name: 'Row B',
        name_fr: 'Traction',
        muscle_group: 'back',
      },
    ])

    expect(rows[0]?.catalogSlug).toBe('traction')
    expect(rows[1]?.catalogSlug).toBe('traction-ffffffff')
  })

  it('keeps the base slug for the same name in two muscle groups', () => {
    const rows = assignUniqueExerciseSlugs([
      { id: 'aaaaaaaa-0000', name: 'L-sit', name_fr: 'L-sit', muscle_group: 'abs' },
      { id: 'bbbbbbbb-0000', name: 'L-sit', name_fr: 'L-sit', muscle_group: 'back' },
      { id: 'cccccccc-0000', name: 'L-sit', name_fr: 'L-sit', muscle_group: 'back' },
    ])

    expect(rows.map((row) => row.catalogSlug)).toEqual(['l-sit', 'l-sit', 'l-sit-cccccccc'])
  })
})