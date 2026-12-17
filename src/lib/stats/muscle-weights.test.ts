import { describe, expect, it } from 'vitest'
import { computeMuscleVolumeStats } from '@/lib/stats/analytics'
import { getExerciseBodyIntensities } from '@/lib/stats/exercise-body-intensities'
import {
  getWeightedMuscles,
  MUSCLE_ROLE_WEIGHTS,
  normalizeSecondaryMuscleGroups,
} from '@/lib/stats/muscle-weights'
import { summarizeTemplateMuscles } from '@/lib/stats/template-muscle-summary'
import { muscleVolumeFromSnapshot } from '@/lib/coach/program-analytics'
import type { WorkoutSummary } from '@/lib/graphql/operations'
import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'

const ratio = MUSCLE_ROLE_WEIGHTS.secondary / MUSCLE_ROLE_WEIGHTS.primary

describe('muscle-weights', () => {
  it('pondère principal = 2, secondaire = 1 (ramené à 1 / 0,5)', () => {
    expect(MUSCLE_ROLE_WEIGHTS).toEqual({ primary: 2, secondary: 1 })
    expect(
      getWeightedMuscles({ muscleGroup: 'chest', secondaryMuscleGroups: ['triceps', 'shoulders'] }),
    ).toEqual([
      { muscle: 'chest', role: 'primary', weight: 1 },
      { muscle: 'triceps', role: 'secondary', weight: ratio },
      { muscle: 'shoulders', role: 'secondary', weight: ratio },
    ])
  })

  it('ignore doublons, principal, valeurs inconnues, corps entier et cardio', () => {
    expect(
      normalizeSecondaryMuscleGroups('chest', ['chest', 'Triceps', 'triceps', 'foo', 'cardio', 'full_body']),
    ).toEqual(['triceps'])
  })

  it('sans secondaires, conserve le comportement historique', () => {
    expect(getWeightedMuscles({ muscleGroup: 'back' })).toEqual([
      { muscle: 'back', role: 'primary', weight: 1 },
    ])
  })

  it('colore les secondaires sur la carte du corps', () => {
    const intensities = getExerciseBodyIntensities('chest', ['triceps'])
    expect(intensities.chest).toBe(1)
    expect(intensities.triceps).toBe(ratio)
    expect(intensities.biceps).toBe(0)
  })

  it('compte les séries pondérées dans les stats athlète', () => {
    const workouts = [
      {
        id: 'w1',
        workout_exercises: [
          {
            exercise: { muscle_group: 'chest', secondary_muscle_groups: ['triceps'] },
            sets: [
              { set_type: 'normal', weight_kg: 100, reps: 5 },
              { set_type: 'normal', weight_kg: 100, reps: 5 },
            ],
          },
        ],
      },
    ] as unknown as WorkoutSummary[]
    const stats = computeMuscleVolumeStats(workouts)
    const chest = stats.find((item) => item.muscle === 'chest')
    const triceps = stats.find((item) => item.muscle === 'triceps')
    expect(chest).toMatchObject({ sets: 2, volume: 1000, sessions: 1, intensity: 1 })
    expect(triceps).toMatchObject({ sets: 2 * ratio, volume: 1000 * ratio, sessions: 1 })
  })

  it('répartit les séries du modèle (éditeur coach) avec les secondaires', () => {
    const summary = summarizeTemplateMuscles([
      { muscleGroup: 'legs', secondaryMuscleGroups: ['glutes'], sets: [{}, {}, {}, {}] },
    ])
    expect(summary.map((s) => [s.muscleGroup, s.workingSets])).toEqual([
      ['legs', 4],
      ['glutes', 4 * ratio],
    ])
  })

  it('volume hebdo du programme inclut les secondaires', () => {
    const snapshot = {
      exercises: [
        {
          muscleGroup: 'back',
          secondaryMuscleGroups: ['biceps'],
          sets: [{ setType: 'normal' }, { setType: 'normal' }, { setType: 'warmup' }],
        },
      ],
    } as unknown as ProgramTemplateSnapshot
    const volume = muscleVolumeFromSnapshot(snapshot)
    expect(volume.back).toBe(2)
    expect(volume.biceps).toBe(2 * ratio)
  })
})
