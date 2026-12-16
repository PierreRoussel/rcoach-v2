import { beforeEach, describe, expect, it, vi } from 'vitest'

const draftStore = vi.hoisted(() => ({ current: undefined as unknown }))
const toastMock = vi.hoisted(() => vi.fn())

vi.mock('sonner', () => ({ toast: toastMock }))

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
import { DUPLICATE_LINE_TOAST } from '@/lib/workout/line-key'

const squat = {
  id: 'squat',
  name: 'Squat',
  muscle_group: 'legs',
}

describe('séance active — même mouvement, plusieurs équipements', () => {
  beforeEach(async () => {
    draftStore.current = undefined
    toastMock.mockClear()
    await useActiveWorkoutStore.getState().startWorkout('Jambes')
  })

  it('ajoute Squat barre puis Squat haltères comme deux lignes distinctes', async () => {
    const store = useActiveWorkoutStore.getState()
    await store.addExercise({ ...squat, equipment: 'barbell' })
    await store.addExercise({ ...squat, equipment: 'dumbbell' })

    const { exercises } = useActiveWorkoutStore.getState()
    expect(exercises.map((exercise) => exercise.equipment)).toEqual(['barbell', 'dumbbell'])
    expect(exercises[0]?.lineKey).toBeTruthy()
    expect(exercises[0]?.lineKey).not.toBe(exercises[1]?.lineKey)
    expect(toastMock).not.toHaveBeenCalled()
  })

  it("ajoute un doublon strict au lieu de l'ignorer, avec un toast", async () => {
    const store = useActiveWorkoutStore.getState()
    await store.addExercise({ ...squat, equipment: 'barbell' })
    await store.addExercise({ ...squat, equipment: 'barbell' })

    expect(useActiveWorkoutStore.getState().exercises).toHaveLength(2)
    expect(toastMock).toHaveBeenCalledWith(DUPLICATE_LINE_TOAST)
  })

  it("change l'équipement de la 2ᵉ ligne même s'il existe déjà sur la 1ʳᵉ", async () => {
    const store = useActiveWorkoutStore.getState()
    await store.addExercise({ ...squat, equipment: 'barbell' })
    await store.addExercise({ ...squat, equipment: 'dumbbell' })
    const secondKey = useActiveWorkoutStore.getState().exercises[1]?.lineKey

    await useActiveWorkoutStore.getState().setExerciseEquipment(1, 'barbell')

    const { exercises } = useActiveWorkoutStore.getState()
    expect(exercises[1]?.equipment).toBe('barbell')
    expect(exercises[1]?.lineKey).toBe(secondKey)
    expect(toastMock).toHaveBeenCalledWith(DUPLICATE_LINE_TOAST)
  })

  it('réordonner conserve les lineKey avec leur ligne', async () => {
    const store = useActiveWorkoutStore.getState()
    await store.addExercise({ ...squat, equipment: 'barbell' })
    await store.addExercise({ ...squat, equipment: 'dumbbell' })
    const [first, second] = useActiveWorkoutStore.getState().exercises

    await useActiveWorkoutStore.getState().reorderExercises(1, 0)

    const reordered = useActiveWorkoutStore.getState().exercises
    expect(reordered[0]?.lineKey).toBe(second?.lineKey)
    expect(reordered[0]?.equipment).toBe('dumbbell')
    expect(reordered[1]?.lineKey).toBe(first?.lineKey)
  })

  it("utilise la lineKey pré-générée par le picker", async () => {
    await useActiveWorkoutStore
      .getState()
      .addExercise({ ...squat, equipment: 'barbell', lineKey: 'picked-line' })

    expect(useActiveWorkoutStore.getState().exercises[0]?.lineKey).toBe('picked-line')
  })
})

describe('restauration d’un brouillon Dexie sans lineKey', () => {
  it('complète les lineKey au chargement et les persiste', async () => {
    // Démarrage de l'app : aucune séance en mémoire (sinon hydrate ne l'écrase pas).
    useActiveWorkoutStore.setState({ startedAt: null, exercises: [] })
    // Laisse se terminer les écritures de brouillon encore en vol des tests précédents
    // (sinon elles écrasent le brouillon de test sur une CI plus lente).
    await new Promise((resolve) => setTimeout(resolve, 20))
    draftStore.current = {
      id: 'current',
      title: 'Ancienne séance',
      startedAt: new Date().toISOString(),
      defaultRestSeconds: 90,
      sourceTemplateExerciseLineup: [{ exerciseId: 'squat', exerciseName: 'Squat' }],
      exercises: [
        {
          exerciseId: 'squat',
          exerciseName: 'Squat',
          equipment: 'barbell',
          defaultRestSeconds: 90,
          sets: [],
        },
        {
          exerciseId: 'squat',
          exerciseName: 'Squat',
          equipment: 'dumbbell',
          defaultRestSeconds: 90,
          sets: [],
        },
      ],
    }

    await useActiveWorkoutStore.getState().hydrate()

    const { exercises, sourceTemplateExerciseLineup } = useActiveWorkoutStore.getState()
    expect(exercises.every((exercise) => Boolean(exercise.lineKey))).toBe(true)
    expect(exercises[0]?.lineKey).not.toBe(exercises[1]?.lineKey)
    expect(sourceTemplateExerciseLineup).toEqual([{ exerciseId: 'squat', exerciseName: 'Squat' }])
    const persisted = draftStore.current as { exercises: Array<{ lineKey?: string }> }
    expect(persisted.exercises.map((exercise) => exercise.lineKey)).toEqual(
      exercises.map((exercise) => exercise.lineKey),
    )
  })
})
