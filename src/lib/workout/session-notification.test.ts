import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/dexie', () => ({
  db: {
    activeDraft: {
      get: vi.fn(async () => undefined),
      put: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    },
  },
}))
vi.mock('@/lib/workout/rest-timer-audio', () => ({
  playRestCompleteBeep: vi.fn(),
  warmUpRestTimerAudio: vi.fn(),
}))
vi.mock('@/lib/workout/timer-haptics', () => ({ notifyRestComplete: vi.fn() }))
vi.mock('@/lib/workout/emom-timer-feedback', () => ({ handleEmomTickEvents: vi.fn() }))

import type { SessionNotificationEvent } from '@rcoach/capacitor-session-notification'

import { useActiveWorkoutStore, type ActiveExerciseEntry } from '@/lib/workout/active-store'
import { playRestCompleteBeep, warmUpRestTimerAudio } from '@/lib/workout/rest-timer-audio'
import { notifyRestComplete } from '@/lib/workout/timer-haptics'
import { replaySessionNotificationEvents } from '@/lib/workout/session-notification'
import { buildSessionNotificationPlan } from '@/lib/workout/session-notification-plan'

type SetPatch = Partial<ActiveExerciseEntry['sets'][number]>

function exercise(id: string, sets: SetPatch[], patch: Partial<ActiveExerciseEntry> = {}): ActiveExerciseEntry {
  return {
    lineKey: id,
    exerciseId: id,
    exerciseName: id,
    exerciseNameFr: null,
    muscleGroup: null,
    equipment: 'barbell',
    trackingMode: 'weighted',
    supersetId: null,
    emomGroupId: null,
    targetReps: null,
    targetWeightKg: null,
    defaultRestSeconds: 90,
    sets: sets.map((set, setIndex) => ({
      setIndex,
      weightKg: null,
      reps: null,
      rpe: null,
      durationSeconds: null,
      setType: 'normal',
      completedAt: null,
      restSeconds: 90,
      ...set,
    })),
    ...patch,
  }
}

const store = () => useActiveWorkoutStore.getState()
const plan = () => buildSessionNotificationPlan(store())!

async function start(exercises: ActiveExerciseEntry[]) {
  await store().startWorkoutFromTemplate('Jambes', exercises)
  return store().startedAt!
}

beforeEach(async () => {
  await store().cancelWorkout()
  vi.clearAllMocks()
})

describe('plan de la notification', () => {
  it('décrit la série en cours, puis le repos et la série suivante', async () => {
    expect(buildSessionNotificationPlan(store())).toBeNull()
    await start([exercise('Squat', [{ weightKg: 82.5, reps: 8 }, { weightKg: 82.5, reps: 6 }])])
    expect(plan()).toMatchObject({ title: 'Jambes', phase: 'ready', endsAt: null })
    expect(plan().steps.map((step) => step.detail)).toEqual([
      'Série 1/2 · 82,5 kg × 8',
      'Série 2/2 · 82,5 kg × 6',
    ])
    expect(plan().steps.map((step) => step.restSeconds)).toEqual([90, 0])

    await store().completeCurrentStep()
    expect(plan()).toMatchObject({ phase: 'rest', endsAt: store().restEndsAt })
    expect(plan().steps).toHaveLength(1)

    store().skipRest()
    await store().completeCurrentStep()
    expect(plan()).toMatchObject({ phase: 'done', steps: [] })
  })

  it('annonce la charge qui sera reportée sur les séries vides', async () => {
    await start([exercise('Squat', [{ weightKg: 60, reps: 10 }, {}])])
    expect(plan().steps[1]!.detail).toBe('Série 2/2 · 60 kg × 10')
  })

  it('sans bouton pour une séance vide ou un EMOM', async () => {
    await store().startWorkout('Libre')
    expect(plan()).toMatchObject({ phase: 'info', steps: [] })
    await store().startWorkout('EMOM', { sessionMode: 'emom', emom: { intervalSeconds: 60, totalMinutes: 10 } })
    expect(plan()).toMatchObject({ phase: 'info', steps: [], endsAt: null })
  })

  it('propose un maintien pour un exercice chronométré', async () => {
    await start([exercise('Gainage', [{ durationSeconds: 45 }], { trackingMode: 'timed', equipment: 'bodyweight' })])
    expect(plan().steps[0]).toMatchObject({ holdSeconds: 45, detail: 'Série 1/1 · 45 s' })
    store().startHold(0, 0)
    expect(plan()).toMatchObject({ phase: 'hold', holdSeconds: 45, endsAt: store().holdEndsAt })
  })

  it('le déroulé prévu est exactement celui de la séance (superset, séries inégales)', async () => {
    await start([
      exercise('A', [{ reps: 8 }, { reps: 8 }, { reps: 8 }], { supersetId: 1 }),
      exercise('B', [{ reps: 8, restSeconds: 0 }, { reps: 8 }], { supersetId: 1 }),
      exercise('C', [{ reps: 5 }]),
    ])
    // Départ au milieu : les séries sautées doivent revenir à la fin.
    store().goToStep(2)
    let expected = plan().steps
    expect(expected).toHaveLength(6)
    while (expected.length > 0) {
      const [done, ...rest] = expected
      await store().completeCurrentStep()
      expect(store().isResting).toBe(rest.length > 0 && done!.restSeconds > 0)
      store().skipRest()
      expect(plan().steps).toEqual(rest)
      expected = rest
    }
    expect(plan().phase).toBe('done')
  })
})

describe('rejeu des actions de la notification', () => {
  const at = Date.now() - 200_000
  const event = (id: number, sessionId: string, patch: Partial<SessionNotificationEvent>) =>
    ({ id, sessionId, type: 'complete', at, exerciseIndex: 0, setIndex: 0, exerciseId: 'Squat', ...patch }) as SessionNotificationEvent

  it('garde les heures réelles et ne refait ni bip ni vibration', async () => {
    const id = await start([exercise('Squat', [{ reps: 8 }, { reps: 8 }, { reps: 8 }])])
    await replaySessionNotificationEvents([
      event(3, id, { setIndex: 1, at: at + 180_000 }),
      event(1, id, {}),
      event(2, id, { type: 'endRest', at: at + 90_000 }),
    ])
    const sets = store().exercises[0]!.sets
    expect(sets.map((set) => set.completedAt)).toEqual([
      new Date(at).toISOString(),
      new Date(at + 180_000).toISOString(),
      null,
    ])
    // Second repos toujours en cours, compté depuis l'appui.
    expect(store()).toMatchObject({ isResting: true, restEndsAt: at + 270_000 })
    expect(playRestCompleteBeep).not.toHaveBeenCalled()
    expect(notifyRestComplete).not.toHaveBeenCalled()
    expect(warmUpRestTimerAudio).not.toHaveBeenCalled()
  })

  it('ignore une autre séance, un exercice remplacé, une action déjà rejouée', async () => {
    const id = await start([exercise('Squat', [{ reps: 8 }, { reps: 8 }])])
    await replaySessionNotificationEvents([
      event(1, 'autre-seance', {}),
      event(2, id, { exerciseId: 'Presse' }),
      event(3, id, { setIndex: 9 }),
    ])
    expect(store().exercises[0]!.sets.every((set) => !set.completedAt)).toBe(true)
    await replaySessionNotificationEvents([event(4, id, {})])
    const endsAt = store().restEndsAt
    await replaySessionNotificationEvents([event(4, id, { at: at + 5_000 })])
    expect(store().restEndsAt).toBe(endsAt)
  })

  it('termine un maintien lancé dans l’app avec sa durée tenue', async () => {
    const id = await start([
      exercise('Gainage', [{ durationSeconds: 45 }, { durationSeconds: 45 }], { trackingMode: 'timed' }),
    ])
    store().startHold(0, 0)
    await replaySessionNotificationEvents([
      event(1, id, { exerciseId: 'Gainage', durationSeconds: 31, at: Date.now() }),
    ])
    expect(store()).toMatchObject({ isHolding: false, isResting: true })
    expect(store().exercises[0]!.sets[0]!.durationSeconds).toBe(31)
  })
})
