import { beforeEach, describe, expect, it, vi } from 'vitest'

const draftStore = vi.hoisted(() => ({ current: undefined as unknown }))

vi.mock('sonner', () => ({ toast: vi.fn() }))

vi.mock('@/lib/db/dexie', () => ({
  db: {
    activeDraft: {
      get: vi.fn(async (key: string) => (key === 'current' ? draftStore.current : undefined)),
      put: vi.fn(async (value: unknown) => {
        draftStore.current = value
      }),
      delete: vi.fn(async () => {
        draftStore.current = undefined
      }),
    },
  },
}))

vi.mock('@/lib/workout/rest-timer-audio', () => ({
  playRestCompleteBeep: vi.fn(),
  warmUpRestTimerAudio: vi.fn(),
}))

vi.mock('@/lib/workout/timer-haptics', () => ({
  notifyRestComplete: vi.fn(),
}))

vi.mock('@/lib/workout/emom-timer-feedback', () => ({
  handleEmomTickEvents: vi.fn(),
}))

import { useActiveWorkoutStore } from '@/lib/workout/active-store'

type DraftShape = { exercises: Array<{ sets: Array<{ setType: string; weightKg: number | null }> }> }

describe('séance active — génération de l’échauffement', () => {
  beforeEach(async () => {
    draftStore.current = undefined
    await useActiveWorkoutStore.getState().startWorkout('Jambes')
    await useActiveWorkoutStore
      .getState()
      .addExercise({ id: 'squat', name: 'Squat', muscle_group: 'legs', equipment: 'barbell' })
    await useActiveWorkoutStore.getState().updatePlannedSet(0, 0, { weightKg: 100, reps: 5 })
  })

  it('insère les échauffements avant la série de travail et persiste le brouillon', async () => {
    const status = await useActiveWorkoutStore.getState().generateWarmupForExercise(0)
    expect(status).toBe('ok')

    const sets = useActiveWorkoutStore.getState().exercises[0]!.sets
    expect(sets.map((set) => [set.setIndex, set.setType, set.weightKg])).toEqual([
      [0, 'warmup', 40],
      [1, 'warmup', 60],
      [2, 'warmup', 80],
      [3, 'normal', 100],
    ])

    const draft = draftStore.current as DraftShape
    expect(draft.exercises[0]!.sets.map((set) => set.setType)).toEqual(['warmup', 'warmup', 'warmup', 'normal'])
  })

  it('régénérer remplace les échauffements non validés', async () => {
    await useActiveWorkoutStore.getState().generateWarmupForExercise(0)
    await useActiveWorkoutStore.getState().updatePlannedSet(0, 3, { weightKg: 120 })
    await useActiveWorkoutStore.getState().generateWarmupForExercise(0)

    const sets = useActiveWorkoutStore.getState().exercises[0]!.sets
    expect(sets.map((set) => set.weightKg)).toEqual([47.5, 72.5, 95, 120])
  })

  it('ne fait rien en EMOM', async () => {
    await useActiveWorkoutStore.getState().startWorkout('EMOM', {
      sessionMode: 'emom',
      emom: { intervalSeconds: 60, totalMinutes: 10 },
    })
    await useActiveWorkoutStore
      .getState()
      .addExercise({ id: 'squat', name: 'Squat', muscle_group: 'legs', equipment: 'barbell' })
    const before = useActiveWorkoutStore.getState().exercises[0]!.sets.length

    expect(await useActiveWorkoutStore.getState().generateWarmupForExercise(0)).toBe('unavailable')
    expect(useActiveWorkoutStore.getState().exercises[0]!.sets).toHaveLength(before)
  })
})
