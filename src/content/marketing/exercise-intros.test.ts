import { describe, expect, it } from 'vitest'

import {
  EXERCISE_GROUP_INTROS,
  EXERCISE_HUB_INTRO,
  exerciseIntroWordCount,
} from '@/content/marketing/exercise-intros'
import { CATALOG_MUSCLE_GROUPS } from '@/lib/seo/muscle-group-slugs'

const ALL = [['hub', EXERCISE_HUB_INTRO] as const, ...Object.entries(EXERCISE_GROUP_INTROS)]

describe('introductions des hubs exercices', () => {
  it('existe pour chaque groupe musculaire du catalogue', () => {
    expect(Object.keys(EXERCISE_GROUP_INTROS).sort()).toEqual([...CATALOG_MUSCLE_GROUPS].sort())
  })

  it.each(ALL)('%s : 150 à 250 mots, au moins deux sections sous H2', (_name, intro) => {
    const words = exerciseIntroWordCount(intro)
    expect(words).toBeGreaterThanOrEqual(150)
    expect(words).toBeLessThanOrEqual(250)
    expect(intro.sections.length).toBeGreaterThanOrEqual(2)
    for (const section of intro.sections) {
      expect(section.title.length).toBeGreaterThan(0)
      expect(section.paragraphs.length).toBeGreaterThan(0)
    }
  })

  it('aborde le choix des exercices sur chaque page de groupe', () => {
    for (const intro of Object.values(EXERCISE_GROUP_INTROS)) {
      expect(intro.sections.some((section) => /^Comment choisir/.test(section.title))).toBe(true)
    }
  })

  it('compte les mots élidés comme un seul mot', () => {
    expect(exerciseIntroWordCount({ lead: 'l’épaule et l’arrière', sections: [] })).toBe(3)
  })
})
