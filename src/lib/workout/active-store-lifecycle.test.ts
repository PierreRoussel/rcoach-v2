import { beforeEach, describe, expect, it, vi } from 'vitest'

const draftTable = vi.hoisted(() => {
  const rows = new Map<string, unknown>()
  return {
    rows,
    get: vi.fn(async (id: string) => rows.get(id)),
    put: vi.fn(async (row: { id: string }) => {
      rows.set(row.id, structuredClone(row))
    }),
    delete: vi.fn(async (id: string) => {
      rows.delete(id)
    }),
  }
})

vi.mock('@/lib/db/dexie', () => ({ db: { activeDraft: draftTable } }))
vi.mock('@/lib/workout/rest-timer-audio', () => ({
  playRestCompleteBeep: vi.fn(),
  warmUpRestTimerAudio: vi.fn(),
}))
vi.mock('@/lib/workout/timer-haptics', () => ({ notifyRestComplete: vi.fn() }))
vi.mock('@/lib/workout/emom-timer-feedback', () => ({ handleEmomTickEvents: vi.fn() }))

import {
  completeSavingDraft,
  isRestorableDraft,
  setActiveDraftOwner,
  useActiveWorkoutStore,
} from '@/lib/workout/active-store'
import type { ActiveExerciseEntry } from '@/lib/workout/active-store'

function exercise(id: string, completed = 0): ActiveExerciseEntry {
  return {
    exerciseId: id,
    exerciseName: id,
    exerciseNameFr: null,
    muscleGroup: null,
    equipment: null,
    trackingMode: 'weighted',
    supersetId: null,
    emomGroupId: null,
    targetReps: 5,
    targetWeightKg: 60,
    defaultRestSeconds: 90,
    sets: [0, 1].map((setIndex) => ({
      setIndex,
      weightKg: 60,
      reps: 5,
      rpe: null,
      durationSeconds: null,
      setType: 'normal' as const,
      completedAt: setIndex < completed ? '2026-12-16T10:00:00.000Z' : null,
      restSeconds: 90,
    })),
  }
}

function resetStore() {
  useActiveWorkoutStore.setState({
    title: '',
    startedAt: null,
    exercises: [],
    activeStepIndex: 0,
    lastCompletedStep: null,
    sourceTemplateId: null,
    coachProgramId: null,
    programSessionId: null,
    coachPrescriptionId: null,
  })
}

describe('active-store — cycle de vie de la séance', () => {
  beforeEach(() => {
    draftTable.rows.clear()
    vi.clearAllMocks()
    resetStore()
  })

  it('démarre une séance libre et persiste le brouillon', async () => {
    await useActiveWorkoutStore.getState().startWorkout('Séance libre')
    const state = useActiveWorkoutStore.getState()
    expect(state.startedAt).not.toBeNull()
    expect(draftTable.rows.get('current')).toMatchObject({ title: 'Séance libre' })
  })

  it('finishWorkout renvoie le brouillon puis efface l’état et Dexie', async () => {
    await useActiveWorkoutStore.getState().startWorkout('A')
    useActiveWorkoutStore.setState({ exercises: [exercise('squat', 1)], coachPrescriptionId: 'p1' })

    const draft = await useActiveWorkoutStore.getState().finishWorkout()
    expect(draft?.exercises).toHaveLength(1)
    expect(draft?.coachPrescriptionId).toBe('p1')
    expect(useActiveWorkoutStore.getState().startedAt).toBeNull()
    expect(useActiveWorkoutStore.getState().exercises).toEqual([])
    expect(draftTable.rows.has('current')).toBe(false)
  })

  it('double appui sur « Terminer » : un seul brouillon est renvoyé', async () => {
    await useActiveWorkoutStore.getState().startWorkout('A')
    useActiveWorkoutStore.setState({ exercises: [exercise('squat', 2)] })

    const [first, second] = await Promise.all([
      useActiveWorkoutStore.getState().finishWorkout(),
      useActiveWorkoutStore.getState().finishWorkout(),
    ])
    expect([first, second].filter(Boolean)).toHaveLength(1)
  })

  it('finishWorkout sans séance renvoie null', async () => {
    expect(await useActiveWorkoutStore.getState().finishWorkout()).toBeNull()
  })

  it('cancelWorkout efface l’état synchrone et le brouillon', async () => {
    await useActiveWorkoutStore.getState().startWorkout('A')
    const pending = useActiveWorkoutStore.getState().cancelWorkout()
    expect(useActiveWorkoutStore.getState().startedAt).toBeNull()
    await pending
    expect(draftTable.rows.has('current')).toBe(false)
  })

  it('hydrate restaure une séance après fermeture de l’app', async () => {
    draftTable.rows.set('current', {
      id: 'current',
      title: 'Push',
      startedAt: '2026-12-16T09:00:00.000Z',
      sessionMode: 'circuit',
      defaultRestSeconds: 120,
      coachProgramId: 'prog',
      programSessionId: 'ps',
      exercises: [exercise('bench', 1)],
    })

    // `true` : l'app annonce « Séance reprise » ; une 2e lecture du même brouillon, non.
    await expect(useActiveWorkoutStore.getState().hydrate()).resolves.toBe(true)
    await expect(useActiveWorkoutStore.getState().hydrate()).resolves.toBe(false)
    const state = useActiveWorkoutStore.getState()
    expect(state.title).toBe('Push')
    expect(state.startedAt).toBe('2026-12-16T09:00:00.000Z')
    expect(state.coachProgramId).toBe('prog')
    expect(state.programSessionId).toBe('ps')
    expect(state.defaultRestSeconds).toBe(120)
    expect(state.exercises[0].sets[0].completedAt).not.toBeNull()
  })

  it('hydrate jette un brouillon corrompu au lieu de planter', async () => {
    draftTable.rows.set('current', { id: 'current', title: 'x', startedAt: 'pas une date' })
    await expect(useActiveWorkoutStore.getState().hydrate()).resolves.toBe(false)
    expect(useActiveWorkoutStore.getState().startedAt).toBeNull()
    expect(draftTable.rows.has('current')).toBe(false)
  })

  it('hydrate survit à une erreur IndexedDB', async () => {
    draftTable.get.mockRejectedValueOnce(new Error('QuotaExceededError'))
    await expect(useActiveWorkoutStore.getState().hydrate()).resolves.toBe(false)
  })

  it('hydrate n’écrase pas une séance démarrée entre-temps', async () => {
    draftTable.rows.set('current', {
      id: 'current',
      title: 'Ancienne',
      startedAt: '2026-12-15T09:00:00.000Z',
      exercises: [],
    })
    useActiveWorkoutStore.setState({ title: 'Nouvelle', startedAt: '2026-12-16T09:00:00.000Z' })
    await expect(useActiveWorkoutStore.getState().hydrate()).resolves.toBe(false)
    expect(useActiveWorkoutStore.getState().title).toBe('Nouvelle')
  })

  it('un brouillon écrit après la fin de séance n’existe pas (pas de séance fantôme)', async () => {
    await useActiveWorkoutStore.getState().startWorkout('A')
    useActiveWorkoutStore.setState({ exercises: [exercise('squat')] })
    await useActiveWorkoutStore.getState().finishWorkout()
    await useActiveWorkoutStore.getState().hydrate()
    expect(useActiveWorkoutStore.getState().startedAt).toBeNull()
  })
})

describe('active-store — enregistrement robuste (RS-P0-01, RS-P0-02, RS-P1-01)', () => {
  beforeEach(() => {
    draftTable.rows.clear()
    vi.clearAllMocks()
    resetStore()
    setActiveDraftOwner(null)
  })

  it('génère un client id au démarrage et le persiste', async () => {
    await useActiveWorkoutStore.getState().startWorkout('A')
    const clientId = useActiveWorkoutStore.getState().clientId
    expect(clientId).toMatch(/[0-9a-f-]{36}/)
    expect(draftTable.rows.get('current')).toMatchObject({ clientId })
  })

  it('finishWorkout conserve la séance sous « saving » jusqu’à confirmation', async () => {
    await useActiveWorkoutStore.getState().startWorkout('A')
    const clientId = useActiveWorkoutStore.getState().clientId
    useActiveWorkoutStore.setState({ exercises: [exercise('squat', 1)] })
    const draft = await useActiveWorkoutStore.getState().finishWorkout()
    expect(draft).toMatchObject({ id: 'saving', status: 'saving', clientId })
    expect(draft?.endedAt).toBeTruthy()
    expect(draftTable.rows.get('saving')).toMatchObject({ clientId })
    expect(draftTable.rows.has('current')).toBe(false)

    await completeSavingDraft('autre-seance')
    expect(draftTable.rows.has('saving')).toBe(true)
    await completeSavingDraft(clientId)
    expect(draftTable.rows.has('saving')).toBe(false)
  })

  it('écriture IndexedDB impossible à la fin : le brouillon en cours est conservé', async () => {
    await useActiveWorkoutStore.getState().startWorkout('A')
    useActiveWorkoutStore.setState({ exercises: [exercise('squat', 1)] })
    draftTable.put.mockRejectedValueOnce(new Error('QuotaExceededError'))
    const draft = await useActiveWorkoutStore.getState().finishWorkout()
    expect(draft).not.toBeNull()
    expect(draftTable.rows.has('current')).toBe(true)
  })

  it('kill entre « Terminer » et l’effacement : la séance n’est pas reproposée', async () => {
    draftTable.rows.set('current', {
      id: 'current',
      title: 'A',
      startedAt: '2026-12-16T09:00:00.000Z',
      clientId: 'c-1',
      exercises: [exercise('squat', 1)],
    })
    draftTable.rows.set('saving', {
      id: 'saving',
      status: 'saving',
      title: 'A',
      startedAt: '2026-12-16T09:00:00.000Z',
      clientId: 'c-1',
      exercises: [exercise('squat', 1)],
    })
    await useActiveWorkoutStore.getState().hydrate()
    expect(useActiveWorkoutStore.getState().startedAt).toBeNull()
    expect(draftTable.rows.has('current')).toBe(false)
    expect(draftTable.rows.has('saving')).toBe(true)
  })

  it('hydrate ignore et purge le brouillon d’un autre utilisateur (RS-P1-01)', async () => {
    setActiveDraftOwner('user-b')
    draftTable.rows.set('current', {
      id: 'current',
      title: 'Séance de A',
      startedAt: '2026-12-16T09:00:00.000Z',
      userId: 'user-a',
      coachPrescriptionId: 'presc-de-a',
      exercises: [],
    })
    await useActiveWorkoutStore.getState().hydrate()
    expect(useActiveWorkoutStore.getState().startedAt).toBeNull()
    expect(draftTable.rows.has('current')).toBe(false)
  })

  it('le brouillon porte l’utilisateur courant', async () => {
    setActiveDraftOwner('user-a')
    await useActiveWorkoutStore.getState().startWorkout('A')
    expect(draftTable.rows.get('current')).toMatchObject({ userId: 'user-a' })
  })
})

describe('active-store — saisie pendant la séance', () => {
  beforeEach(async () => {
    draftTable.rows.clear()
    resetStore()
    await useActiveWorkoutStore.getState().startWorkout('Séance')
    useActiveWorkoutStore.setState({ exercises: [exercise('squat'), exercise('bench')] })
  })

  it('valider une série deux fois (double appui, commande montre rejouée) est sans effet', async () => {
    const store = useActiveWorkoutStore.getState()
    await store.completeStep(0, 0, { weightKg: 80, reps: 5 })
    const firstCompletedAt = useActiveWorkoutStore.getState().exercises[0].sets[0].completedAt
    await useActiveWorkoutStore.getState().completeStep(0, 0, { weightKg: 999, reps: 1 })
    const set = useActiveWorkoutStore.getState().exercises[0].sets[0]
    expect(set.completedAt).toBe(firstCompletedAt)
    expect(set.weightKg).toBe(80)
  })

  it('ignore une commande sur un index inexistant (montre désynchronisée)', async () => {
    const before = useActiveWorkoutStore.getState().exercises
    await useActiveWorkoutStore.getState().completeStep(5, 0, { weightKg: 10, reps: 1 })
    await useActiveWorkoutStore.getState().completeStep(0, 9, { weightKg: 10, reps: 1 })
    expect(useActiveWorkoutStore.getState().exercises).toEqual(before)
  })

  it('ignore une validation sans séance en cours', async () => {
    await useActiveWorkoutStore.getState().cancelWorkout()
    await useActiveWorkoutStore.getState().completeStep(0, 0, { weightKg: 10, reps: 1 })
    expect(draftTable.rows.has('current')).toBe(false)
  })

  it('réordonner puis supprimer un exercice conserve les séries validées et persiste', async () => {
    await useActiveWorkoutStore.getState().completeStep(1, 0, { weightKg: 50, reps: 10 })
    await useActiveWorkoutStore.getState().reorderExercises(1, 0)
    expect(useActiveWorkoutStore.getState().exercises.map((e) => e.exerciseId)).toEqual([
      'bench',
      'squat',
    ])
    expect(useActiveWorkoutStore.getState().exercises[0].sets[0].completedAt).not.toBeNull()

    await useActiveWorkoutStore.getState().removeExercise(1)
    const persisted = draftTable.rows.get('current') as { exercises: { exerciseId: string }[] }
    expect(persisted.exercises.map((e) => e.exerciseId)).toEqual(['bench'])
  })

  it('le brouillon persisté après une validation permet la reprise après kill', async () => {
    await useActiveWorkoutStore.getState().completeStep(0, 0, { weightKg: 82.5, reps: 5 })
    resetStore()
    await useActiveWorkoutStore.getState().hydrate()
    const set = useActiveWorkoutStore.getState().exercises[0].sets[0]
    expect(set.weightKg).toBe(82.5)
    expect(set.completedAt).not.toBeNull()
  })
})

describe('isRestorableDraft', () => {
  const base = { id: 'current', title: 't', startedAt: '2026-12-16T00:00:00.000Z', exercises: [] }

  it.each([
    ['null', null],
    ['chaîne', 'oops'],
    ['sans startedAt', { ...base, startedAt: undefined }],
    ['date invalide', { ...base, startedAt: 'demain' }],
    ['exercises absent', { ...base, exercises: undefined }],
    ['exercice sans sets', { ...base, exercises: [{ exerciseId: 'a' }] }],
    ['exercice null', { ...base, exercises: [null] }],
  ])('rejette %s', (_label, draft) => {
    expect(isRestorableDraft(draft)).toBe(false)
  })

  it('accepte un brouillon minimal (séance vide)', () => {
    expect(isRestorableDraft(base)).toBe(true)
  })

  it('accepte une séance démarrée juste avant minuit (fuseau)', () => {
    expect(isRestorableDraft({ ...base, startedAt: '2026-12-16T23:59:59+01:00' })).toBe(true)
  })
})

describe('version de la séance', () => {
  it('est appliquée au démarrage, gardée après fermeture, puis remise à zéro', async () => {
    resetStore()
    const store = useActiveWorkoutStore.getState()
    await store.startWorkoutFromTemplate('Jambes', [exercise('a')], 90, 't-1', { sessionLevel: 'light' })
    expect(useActiveWorkoutStore.getState().exercises[0]!.sets[0]).toMatchObject({ weightKg: 52.5, adjustedLevel: 'light' })

    await store.completeStep(0, 0, { weightKg: 52.5, reps: 5 })
    useActiveWorkoutStore.setState({ startedAt: null, exercises: [], sessionLevel: 'planned' })
    await store.hydrate()
    expect(useActiveWorkoutStore.getState().sessionLevel).toBe('light')

    await store.applySessionLevel('planned')
    expect(useActiveWorkoutStore.getState().exercises[0]!.sets.map((set) => set.weightKg)).toEqual([52.5, 60])

    const draft = await store.finishWorkout()
    expect(draft).toMatchObject({ sessionLevel: 'planned' })
    expect(draft!.exercises[0]!.sets[0]!.adjustedLevel).toBe('light')
    expect(useActiveWorkoutStore.getState().sessionLevel).toBe('planned')
  })

  it('EMOM : ne change plus la cible une fois une minute faite', async () => {
    resetStore()
    const store = useActiveWorkoutStore.getState()
    await store.startWorkoutFromTemplate('EMOM', [{ ...exercise('a'), sets: [] }], 90, null, {
      sessionMode: 'emom', emom: { intervalSeconds: 60, totalMinutes: 10 },
    })
    const emom = useActiveWorkoutStore.getState().emom!
    useActiveWorkoutStore.setState({ emom: { ...emom, minuteLogs: { 0: { loggedAt: '2026-12-16T10:00:00.000Z' } } as typeof emom.minuteLogs } })
    await store.applySessionLevel('easy')
    expect(useActiveWorkoutStore.getState()).toMatchObject({ sessionLevel: 'planned' })
    expect(useActiveWorkoutStore.getState().exercises[0]!.targetWeightKg).toBe(60)
  })
})
