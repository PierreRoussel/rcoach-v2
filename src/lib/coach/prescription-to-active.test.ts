import { describe, expect, it } from 'vitest'

import type { CoachPrescription } from '@/lib/coach/prescription-types'
import { coachPrescriptionToActiveExercises } from '@/lib/coach/prescription-to-active'

const sample: CoachPrescription = {
  id: 'rx-1',
  coach_id: 'coach-1',
  title: 'Force haut',
  coach_prescription_exercises: [
    {
      id: 'line-1',
      sort_order: 0,
      exercise_id: 'ex-1',
      coach_comment: 'Contrôle la descente',
      illustration_file_id: 'img-1',
      illustration_source: 'coach_upload',
      exercise: {
        id: 'ex-1',
        name: 'Bench Press',
        name_fr: 'Développé couché',
      },
      coach_prescription_sets: [
        {
          set_index: 0,
          rest_seconds: 90,
          set_type: 'normal',
          reps: 8,
          weight_kg: 60,
          target_rpe: 7.5,
        },
      ],
    },
  ],
}

describe('coachPrescriptionToActiveExercises', () => {
  it('mappe overlays et RPE cibles sur le draft actif', () => {
    const exercises = coachPrescriptionToActiveExercises(sample)
    expect(exercises).toHaveLength(1)
    expect(exercises[0]?.coachOverlay?.coachComment).toBe('Contrôle la descente')
    expect(exercises[0]?.sets[0]?.targetRpe).toBe(7.5)
    expect(exercises[0]?.exerciseNameFr).toBe('Développé couché')
  })
})