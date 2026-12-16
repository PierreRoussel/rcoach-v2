import { beforeEach, describe, expect, it, vi } from 'vitest'

const rows = vi.hoisted(() => new Map<string, unknown>())
const sync = vi.hoisted(() => vi.fn())

vi.mock('@/lib/db/dexie', () => ({
  db: {
    activeDraft: {
      get: vi.fn(async (id: string) => rows.get(id)),
      put: vi.fn(async (row: { id: string }) => rows.set(row.id, row)),
      delete: vi.fn(async (id: string) => rows.delete(id)),
    },
  },
}))
vi.mock('@/lib/graphql/sync-queue', async () => {
  class WorkoutSyncDeferredError extends Error {}
  return {
    syncWorkoutDraft: sync,
    WorkoutSyncDeferredError,
    isWorkoutSyncDeferredError: (error: unknown) => error instanceof WorkoutSyncDeferredError,
  }
})
vi.mock('@/lib/workout/rest-timer-audio', () => ({
  playRestCompleteBeep: vi.fn(),
  warmUpRestTimerAudio: vi.fn(),
}))
vi.mock('@/lib/workout/timer-haptics', () => ({ notifyRestComplete: vi.fn() }))
vi.mock('@/lib/workout/emom-timer-feedback', () => ({ handleEmomTickEvents: vi.fn() }))

import type { ActiveWorkoutDraft } from '@/lib/db/dexie'
import * as syncQueue from '@/lib/graphql/sync-queue'
import { setActiveDraftOwner } from '@/lib/workout/active-store'
import {
  finishedDraftToSyncDraft,
  recoverSavingDraft,
  saveFinishedDraft,
} from '@/lib/workout/finished-draft-sync'
import type { NhostClient } from '@nhost/nhost-js'

const nhost = {} as NhostClient

const savingDraft: ActiveWorkoutDraft = {
  id: 'saving',
  status: 'saving',
  clientId: 'c-1',
  endedAt: '2026-12-16T10:00:00.000Z',
  title: 'Jambes',
  startedAt: '2026-12-16T09:00:00.000Z',
  coachPrescriptionId: 'presc',
  exercises: [
    {
      exerciseId: 'squat',
      exerciseName: 'Squat',
      sets: [
        { setIndex: 0, weightKg: 100, reps: 5, completedAt: '2026-12-16T09:10:00.000Z' },
        { setIndex: 1, weightKg: 100, reps: 5, completedAt: null },
      ],
    },
  ],
} as ActiveWorkoutDraft

describe('finished draft save (RS-P0-02)', () => {
  beforeEach(() => {
    rows.clear()
    vi.clearAllMocks()
    setActiveDraftOwner(null)
    rows.set('saving', savingDraft)
  })

  it('maps the draft with client id, fixed end time and prescription', () => {
    const payload = finishedDraftToSyncDraft(savingDraft)
    expect(payload).toMatchObject({
      clientId: 'c-1',
      endedAt: '2026-12-16T10:00:00.000Z',
      coachPrescriptionId: 'presc',
    })
    expect(payload.exercises[0].sets).toHaveLength(1)
  })

  it('keeps the draft when neither the insert nor the queue succeeded', async () => {
    sync.mockRejectedValueOnce(new Error('QuotaExceededError'))
    await expect(saveFinishedDraft(nhost, savingDraft)).rejects.toThrow('QuotaExceededError')
    expect(rows.has('saving')).toBe(true)
  })

  it('removes the draft once queued offline', async () => {
    sync.mockRejectedValueOnce(new syncQueue.WorkoutSyncDeferredError())
    await expect(saveFinishedDraft(nhost, savingDraft)).resolves.toEqual({ status: 'queued' })
    expect(rows.has('saving')).toBe(false)
  })

  it('recovers a draft left by a kill between finish and save', async () => {
    sync.mockResolvedValueOnce('w1')
    await expect(recoverSavingDraft(nhost)).resolves.toBe('saved')
    expect(rows.has('saving')).toBe(false)
  })

  it('does not recover the draft of another account', async () => {
    setActiveDraftOwner('other')
    rows.set('saving', { ...savingDraft, userId: 'owner' })
    await expect(recoverSavingDraft(nhost)).resolves.toBe('none')
    expect(sync).not.toHaveBeenCalled()
  })
})

describe('finishedDraftToSyncDraft — écarts séance coach', () => {
  it('garde les exercices prévus non faits avec 0 série et le motif d’écart', () => {
    const draft = {
      ...savingDraft,
      programSessionId: 'ps-1',
      sourceTemplateExerciseLineup: [{ exerciseId: 'squat' }, { exerciseId: 'fente' }],
      exercises: [
        {
          ...savingDraft.exercises[0],
          prescribedExerciseId: 'squat',
          deviationReason: 'douleur',
        },
      ],
    } as ActiveWorkoutDraft
    const payload = finishedDraftToSyncDraft(draft)
    expect(payload.coachPrescriptionId).toBe('presc')
    expect(payload.clientId).toBe('c-1')
    expect(payload.exercises[0]).toMatchObject({ prescribedExerciseId: 'squat', deviationReason: 'douleur' })
    expect(payload.exercises[1]).toEqual({ exerciseId: 'fente', skipped: true, sets: [] })
  })

  it('ignore les écarts hors séance de programme', () => {
    const payload = finishedDraftToSyncDraft(savingDraft)
    expect(payload.exercises).toHaveLength(1)
    expect(payload.exercises[0]?.prescribedExerciseId).toBeNull()
  })
})
