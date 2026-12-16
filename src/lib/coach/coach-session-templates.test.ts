import { describe, expect, it } from 'vitest'

import {
  filterCoachTemplatesByQuery,
  mergeCoachLibraryTemplates,
} from '@/lib/coach/coach-session-templates'
import type { WorkoutTemplate } from '@/lib/graphql/operations'

function template(id: string, name: string, exercises: string[] = []): WorkoutTemplate {
  return {
    id,
    name,
    created_at: '',
    updated_at: '',
    default_rest_seconds: 90,
    workout_template_exercises: exercises.map((exerciseName, index) => ({
      id: `${id}-${index}`,
      sort_order: index,
      exercise: { id: `e${index}`, name: exerciseName, name_fr: exerciseName },
    })) as WorkoutTemplate['workout_template_exercises'],
  }
}

describe('coach session templates', () => {
  it('ajoute seulement les séances perso déjà posées dans le programme', () => {
    const merged = mergeCoachLibraryTemplates(
      [template('c1', 'Push')],
      [template('p1', 'Perso A'), template('p2', 'Perso B'), template('c1', 'Push')],
      ['p2', 'c1'],
    )
    expect(merged.map((item) => item.id)).toEqual(['c1', 'p2'])
  })

  it('cherche sans accents dans le nom et les exercices', () => {
    const list = [template('a', 'Haut du corps', ['Développé couché']), template('b', 'Jambes', ['Squat'])]
    expect(filterCoachTemplatesByQuery(list, 'developpe').map((item) => item.id)).toEqual(['a'])
    expect(filterCoachTemplatesByQuery(list, 'JAMB').map((item) => item.id)).toEqual(['b'])
    expect(filterCoachTemplatesByQuery(list, '  ')).toHaveLength(2)
  })
})
