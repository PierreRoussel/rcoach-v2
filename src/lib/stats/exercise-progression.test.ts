import { describe, expect, it } from 'vitest'

import {
  buildExerciseCatalog,
  buildExerciseProgression,
  buildExerciseSessions,
  exerciseEquipmentUsage,
  resolvePeriodRange,
  resolveStatsEquipment,
} from '@/lib/stats/exercise-progression'
import type { ExerciseMetric } from '@/lib/stats/exercise-metric'
import { line, workout as buildWorkout } from '@/lib/stats/workout-fixture'
import type { WorkoutSummary } from '@/lib/graphql/operations'

function workout(
  id: string,
  startedAt: string,
  exerciseId: string,
  sets: WorkoutSummary['workout_exercises'][number]['sets'],
): WorkoutSummary {
  return {
    id,
    title: `Workout ${id}`,
    started_at: startedAt,
    ended_at: startedAt,
    workout_exercises: [
      {
        id: `we-${id}`,
        exercise: {
          id: exerciseId,
          name: 'Bench Press',
          muscle_group: 'chest',
          equipment: 'barbell',
        },
        sets,
      },
    ],
  }
}

describe('resolvePeriodRange', () => {
  it('returns last 3 months for 3m', () => {
    const now = new Date('2026-06-15T12:00:00Z')
    const range = resolvePeriodRange('3m', now)

    expect(range.start?.getFullYear()).toBe(2026)
    expect(range.start?.getMonth()).toBe(2)
    expect(range.end.getMonth()).toBe(5)
  })
})

describe('buildExerciseCatalog', () => {
  it('sorts exercises by session count descending', () => {
    const workouts = [
      workout('1', '2026-06-01T10:00:00Z', 'ex-a', [
        { set_index: 0, weight_kg: 50, reps: 5, set_type: 'normal', rpe: 8 },
      ]),
      workout('2', '2026-06-02T10:00:00Z', 'ex-b', [
        { set_index: 0, weight_kg: 40, reps: 8, set_type: 'normal', rpe: 7 },
      ]),
      workout('3', '2026-06-03T10:00:00Z', 'ex-a', [
        { set_index: 0, weight_kg: 52, reps: 5, set_type: 'normal', rpe: 8.5 },
      ]),
    ]

    const catalog = buildExerciseCatalog(workouts)

    expect(catalog.map((entry) => entry.exerciseId)).toEqual(['ex-a', 'ex-b'])
    expect(catalog[0]?.sessionCount).toBe(2)
    expect(catalog[0]?.currentPerformance).toBe('5x52kg @8.5')
  })
})

const bench = (...sets: Parameters<typeof line>[1]) =>
  line('Bench Press', sets, { equipment: 'barbell', exercise: { equipment: 'barbell' } })

function progression(
  workouts: WorkoutSummary[],
  period: Parameters<typeof buildExerciseProgression>[1],
  now = '2026-06-15T12:00:00Z',
  metric: ExerciseMetric | null = null,
) {
  const exerciseId = workouts[0]!.workout_exercises[0]!.exercise!.id
  return buildExerciseProgression(
    buildExerciseSessions(workouts, exerciseId),
    period,
    metric,
    new Date(now),
  )
}

describe('buildExerciseProgression', () => {
  it('suit le 1RM estimé d’un exercice chargé', () => {
    const result = progression(
      [
        buildWorkout('2026-06-01T10:00:00Z', bench([5, 54])),
        buildWorkout('2026-05-01T10:00:00Z', bench([5, 50])),
      ],
      'all',
    )
    expect(result.metric).toBe('oneRm')
    expect(result.timeline.map(({ label }) => label)).toEqual(['5x50kg', '5x54kg'])
    expect(result.best?.value).toBe(63)
  })

  it('un exercice au poids du corps a sa courbe en reps', () => {
    const result = progression(
      [
        buildWorkout('2026-05-01T10:00:00Z', line('Pull Up', [12, 10])),
        buildWorkout('2026-06-01T10:00:00Z', line('Pull Up', [14, 11])),
      ],
      'all',
    )
    expect(result.metric).toBe('maxReps')
    expect(result.timeline.map(({ value }) => value)).toEqual([12, 14])
    expect(result.comparison).toMatchObject({ delta: 2, deltaPercent: 16.7 })
  })

  it('un maintien a sa courbe en durée, sans carte RPE', () => {
    const result = progression(
      [buildWorkout('2026-06-01T10:00:00Z', line('Plank', [{ duration_seconds: 70 }]))],
      'all',
    )
    expect(result.metric).toBe('duration')
    expect(result.timeline[0]?.value).toBe(70)
    expect(result.highRpeComparison).toBeNull()
  })

  it('un seul point quand l’exercice revient deux fois dans la séance', () => {
    const result = progression(
      [buildWorkout('2026-06-01T10:00:00Z', bench([5, 50]), bench([5, 60]))],
      'all',
    )
    expect(result.timeline.map(({ label }) => label)).toEqual(['5x60kg'])
  })

  it('un onglet sans données retombe sur l’onglet par défaut', () => {
    const workouts = [buildWorkout('2026-06-01T10:00:00Z', line('Pull Up', [12, 10]))]
    expect(progression(workouts, 'all', undefined, 'oneRm').metric).toBe('maxReps')
    expect(progression(workouts, 'all', undefined, 'totalReps').best?.value).toBe(22)
  })

  it('signale un 1RM tiré d’une série de plus de 12 reps', () => {
    const roughness = (reps: number) =>
      progression([buildWorkout('2026-06-01T10:00:00Z', bench([reps, 50]))], 'all').timeline[0]
        ?.isRough
    expect(roughness(12)).toBe(false)
    expect(roughness(13)).toBe(true)
  })

  it.each([
    ['year', '2026-03-10T12:00:00Z', '2026-01-10T10:00:00Z', '2026-03-05T10:00:00Z'],
    ['month', '2026-03-10T12:00:00Z', '2026-03-02T10:00:00Z', '2026-03-09T10:00:00Z'],
    ['3m', '2026-06-15T12:00:00Z', '2026-03-20T10:00:00Z', '2026-06-10T10:00:00Z'],
  ] as const)('compare début et fin de période : %s, le %s', (period, now, early, late) => {
    const { comparison } = progression(
      [buildWorkout(early, bench([5, 60])), buildWorkout(late, bench([5, 66]))],
      period,
      now,
    )
    expect(comparison.baseline?.label).toBe('5x60kg')
    expect(comparison.current?.label).toBe('5x66kg')
    expect(comparison.delta).toBe(7)
  })

  it('à RPE élevé, compare des reps et non des kg au poids du corps', () => {
    const { highRpeComparison } = progression(
      [
        buildWorkout('2026-04-01T10:00:00Z', line('Pull Up', [{ reps: 10, rpe: 9 }, 14])),
        buildWorkout('2026-06-10T10:00:00Z', line('Pull Up', [{ reps: 12, rpe: 8 }])),
      ],
      '3m',
    )
    expect(highRpeComparison).toMatchObject({ baseline: { value: 10 }, current: { value: 12 }, delta: 2 })
  })
})

describe('stats par instance (même mouvement, plusieurs équipements)', () => {
  function squatWorkout(
    id: string,
    startedAt: string,
    lines: Array<{ equipment: string | null; weight: number }>,
  ): WorkoutSummary {
    return {
      id,
      title: `Jambes ${id}`,
      started_at: startedAt,
      ended_at: startedAt,
      workout_exercises: lines.map((line, index) => ({
        id: `we-${id}-${index}`,
        equipment: line.equipment,
        exercise: { id: 'squat', name: 'Squat', muscle_group: 'legs', equipment: 'barbell' },
        sets: [{ set_index: 0, weight_kg: line.weight, reps: 5, set_type: 'normal', rpe: null }],
      })),
    }
  }

  const workouts = [
    squatWorkout('1', '2026-06-01T10:00:00Z', [{ equipment: 'barbell', weight: 100 }]),
    squatWorkout('2', '2026-06-05T10:00:00Z', [{ equipment: 'barbell', weight: 102 }]),
    squatWorkout('3', '2026-06-10T10:00:00Z', [
      { equipment: 'barbell', weight: 105 },
      { equipment: 'dumbbell', weight: 24 },
    ]),
    squatWorkout('4', '2026-06-20T10:00:00Z', [{ equipment: 'dumbbell', weight: 26 }]),
  ]

  it('filtre la courbe par équipement (3 points barre, 2 haltères)', () => {
    expect(
      buildExerciseSessions(workouts, { exerciseId: 'squat', equipment: 'barbell' }),
    ).toHaveLength(3)
    expect(
      buildExerciseSessions(workouts, { exerciseId: 'squat', equipment: 'dumbbell' }),
    ).toHaveLength(2)
  })

  it('compte les séances distinctes et liste les perfs par équipement', () => {
    const [entry] = buildExerciseCatalog(workouts)

    expect(entry?.sessionCount).toBe(4)
    expect(entry?.equipmentPerformances?.map((perf) => perf.equipment)).toEqual([
      'dumbbell',
      'barbell',
    ])
    expect(entry?.equipmentPerformances?.map((perf) => perf.sessionCount)).toEqual([2, 3])
  })

  it('équipement absent ou inconnu → dernier utilisé', () => {
    const usage = exerciseEquipmentUsage(workouts, 'squat')

    expect(resolveStatsEquipment(usage, undefined)).toBe('dumbbell')
    expect(resolveStatsEquipment(usage, 'kettlebell')).toBe('dumbbell')
    expect(resolveStatsEquipment(usage, 'barbell')).toBe('barbell')
    expect(resolveStatsEquipment([], 'barbell')).toBeNull()
  })

  it("lit l'équipement catalogue quand la ligne n'en a pas", () => {
    const legacy = [squatWorkout('9', '2026-06-01T10:00:00Z', [{ equipment: null, weight: 90 }])]

    expect(
      buildExerciseSessions(legacy, { exerciseId: 'squat', equipment: 'barbell' }),
    ).toHaveLength(1)
  })
})
