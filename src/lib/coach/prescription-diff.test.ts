import { describe, expect, it } from 'vitest'

import { diffPrescribedVsDone, latestPainWorkout } from '@/lib/coach/prescription-diff'

const p = (exerciseId: string, weightKg: number, reps: number, count = 3) => ({
  exerciseId,
  exerciseName: exerciseId,
  muscleGroup: null,
  equipment: null,
  sets: Array.from({ length: count }, () => ({
    setType: 'normal',
    weightKg,
    reps,
    restSeconds: 90,
    durationSeconds: null,
    targetRpe: null,
  })),
})

const d = (exercise_id: string, weight: number, reps: number, count = 3, extra = {}) => ({
  exercise_id,
  exercise: { name: exercise_id },
  sets: Array.from({ length: count }, () => ({ weight_kg: weight, reps, set_type: 'normal' })),
  ...extra,
})

describe('diffPrescribedVsDone', () => {
  it('conforme malgré +2,5 kg', () => {
    const diff = diffPrescribedVsDone({ exercises: [p('squat', 100, 5)] }, [d('squat', 102.5, 5)])
    expect(diff.status).toBe('conforme')
    expect(diff.rows[0].badges.map((b) => b.label)).toEqual(['+2.5 kg'])
  })

  it('adaptée : remplacement douleur + exercice sauté', () => {
    const diff = diffPrescribedVsDone(
      { exercises: [p('squat', 100, 5), p('row', 60, 10)] },
      [d('leg-press', 150, 10, 3, { prescribed_exercise_id: 'squat', deviation_reason: 'douleur' })],
    )
    expect(diff.status).toBe('adaptee')
    expect(diff.hasPain).toBe(true)
    expect(diff.rows[0].badges[0]).toEqual({ label: 'Remplacé (douleur)', tone: 'pain' })
    expect(diff.rows[1].badges[0].label).toBe('Sauté')
  })

  it('adaptée si la charge totale s’écarte de plus de 10 %', () => {
    expect(diffPrescribedVsDone({ exercises: [p('bench', 80, 8)] }, [d('bench', 80, 8, 2)]).status).toBe('adaptee')
  })

  it('ligne sautée explicite et exercice ajouté', () => {
    const diff = diffPrescribedVsDone(
      { exercises: [p('a', 50, 10)] },
      [d('a', 0, 0, 0, { skipped: true }), d('curl', 15, 12)],
    )
    expect(diff.rows.map((r) => r.badges[0]?.label)).toEqual(['Sauté', 'Ajouté'])
  })
})

describe('latestPainWorkout', () => {
  const now = new Date('2026-12-16T12:00:00Z')
  it('ne retient que la douleur des 14 derniers jours', () => {
    const workouts = [
      { id: 'old', started_at: '2026-11-20T10:00:00Z', workout_exercises: [{ deviation_reason: 'douleur' }] },
      { id: 'recent', started_at: '2026-12-10T10:00:00Z', workout_exercises: [{ deviation_reason: 'douleur' }] },
      { id: 'ok', started_at: '2026-12-15T10:00:00Z', workout_exercises: [{ deviation_reason: null }] },
    ]
    expect(latestPainWorkout(workouts, now)?.id).toBe('recent')
    expect(latestPainWorkout(workouts.slice(0, 1), now)).toBeNull()
  })
})
