import { describe, expect, it } from 'vitest'

import {
  programDayFromTemplateSnapshot,
  summarizeTargetReps,
} from './program-day-from-template'
import type { ProgramTemplateSnapshot } from './program-snapshot'

const set = (
  reps: number | null,
  setType = 'normal',
  durationSeconds: number | null = null,
): ProgramTemplateSnapshot['exercises'][number]['sets'][number] => ({
  setType,
  reps,
  weightKg: null,
  restSeconds: 90,
  durationSeconds,
  targetRpe: null,
})

const snapshot = (
  name: string,
  exercises: ProgramTemplateSnapshot['exercises'],
): ProgramTemplateSnapshot => ({
  version: 1,
  templateId: 't',
  name,
  defaultRestSeconds: 90,
  sessionMode: 'classic',
  emomIntervalSeconds: null,
  emomTotalMinutes: null,
  capturedAt: '2026-01-01T00:00:00Z',
  exercises,
})

describe('summarizeTargetReps', () => {
  it('donne une valeur unique ou une plage', () => {
    expect(summarizeTargetReps([set(5), set(5)])).toBe('5')
    expect(summarizeTargetReps([set(12), set(8), set(10)])).toBe('8-12')
  })

  it('retombe sur la durée, puis sur null', () => {
    expect(summarizeTargetReps([set(null, 'normal', 30)])).toBe('30s')
    expect(summarizeTargetReps([set(null, 'normal', 30), set(null, 'normal', 45)])).toBe('30-45s')
    expect(summarizeTargetReps([set(null)])).toBeNull()
  })
})

describe('programDayFromTemplateSnapshot', () => {
  it('compte les séries de travail sans les échauffements', () => {
    const day = programDayFromTemplateSnapshot(
      snapshot('Push A', [
        {
          exerciseId: 'bench',
          exerciseName: 'Développé couché',
          muscleGroup: 'chest',
          equipment: 'barbell',
          sets: [set(10, 'warmup'), set(5), set(5), set(5, 'failure')],
        },
      ]),
    )
    expect(day).toEqual({
      name: 'Push A',
      exercises: [{ exerciseId: 'bench', equipment: 'barbell', targetSets: 3, targetReps: '5' }],
    })
  })

  it('garde les échauffements si l’exercice n’a rien d’autre, et nomme une séance sans nom', () => {
    const day = programDayFromTemplateSnapshot(
      snapshot('  ', [
        { exerciseId: 'x', exerciseName: 'X', muscleGroup: null, equipment: null, sets: [set(15, 'warmup')] },
        { exerciseId: 'y', exerciseName: 'Y', muscleGroup: null, equipment: null, sets: [] },
      ]),
    )
    expect(day.name).toBe('Séance importée')
    expect(day.exercises[0]).toMatchObject({ targetSets: 1, targetReps: '15' })
    expect(day.exercises[1]).toMatchObject({ targetSets: 1, targetReps: null })
  })
})
