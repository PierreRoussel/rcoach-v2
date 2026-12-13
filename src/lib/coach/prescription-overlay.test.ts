import { describe, expect, it } from 'vitest'

import {
  activeExercisesHaveCoachTargetRpe,
  hasCoachExerciseOverlay,
  normalizeCoachOverlay,
} from '@/lib/coach/prescription-overlay'

describe('prescription-overlay', () => {
  it('affiche le chip COACH si commentaire ou illustration', () => {
    expect(hasCoachExerciseOverlay({ coachOverlay: undefined })).toBe(false)
    expect(
      hasCoachExerciseOverlay({
        coachOverlay: { coachComment: '  ', illustrationFileId: null },
      }),
    ).toBe(false)
    expect(
      hasCoachExerciseOverlay({
        coachOverlay: { coachComment: 'Garde le dos plat', illustrationFileId: null },
      }),
    ).toBe(true)
    expect(
      hasCoachExerciseOverlay({
        coachOverlay: { coachComment: null, illustrationFileId: 'file-1' },
      }),
    ).toBe(true)
  })

  it('normalise les overlays vides', () => {
    expect(normalizeCoachOverlay({ coachComment: '  ' })).toBeUndefined()
    expect(normalizeCoachOverlay({ coachComment: 'Ok' })?.coachComment).toBe('Ok')
  })

  it('détecte les RPE cibles coach dans le draft', () => {
    expect(
      activeExercisesHaveCoachTargetRpe([
        {
          exerciseId: 'e1',
          exerciseName: 'Squat',
          sets: [{ setIndex: 0, setType: 'normal', weightKg: null, reps: 5, completedAt: null }],
        },
      ]),
    ).toBe(false)
    expect(
      activeExercisesHaveCoachTargetRpe([
        {
          exerciseId: 'e1',
          exerciseName: 'Squat',
          sets: [
            {
              setIndex: 0,
              setType: 'normal',
              weightKg: null,
              reps: 5,
              completedAt: null,
              targetRpe: 8,
            },
          ],
        },
      ]),
    ).toBe(true)
  })
})