import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SyncQueueItem } from '@/lib/db/dexie'

const queue = vi.hoisted(() => {
  const rows = new Map<number, SyncQueueItem>()
  let nextId = 1
  return {
    rows,
    reset() {
      rows.clear()
      nextId = 1
    },
    add: vi.fn(async (item: SyncQueueItem) => {
      const id = nextId++
      rows.set(id, { ...item, id })
      return id
    }),
    delete: vi.fn(async (id: number) => {
      rows.delete(id)
    }),
    update: vi.fn(async (id: number, changes: Partial<SyncQueueItem>) => {
      const row = rows.get(id)
      if (row) rows.set(id, { ...row, ...changes })
    }),
    orderBy: vi.fn(() => ({
      toArray: async () =>
        [...rows.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    })),
  }
})

const insert = vi.hoisted(() => vi.fn())
const plainRequest = vi.hoisted(() => vi.fn())

vi.mock('@/lib/db/dexie', () => ({ db: { syncQueue: queue } }))
vi.mock('@/lib/graphql/line-equipment-request', () => ({
  graphqlRequestWithLineEquipmentFallback: insert,
}))
vi.mock('@/lib/graphql/request', () => ({ graphqlRequest: plainRequest }))
vi.mock('@/lib/graphql/nutrition-sync-queue', () => ({
  flushNutritionSyncQueue: vi.fn(async () => ({ syncedCount: 0, affectedDates: [] })),
}))

import {
  MAX_WORKOUT_SYNC_ATTEMPTS,
  buildWorkoutInsertObject,
  classifyWorkoutSyncError,
  nextSyncItemStateAfterError,
  retryFailedWorkoutSync,
  enqueueWorkoutInsert,
  stripUnknownWorkoutColumns,
  flushSyncQueue,
  sanitizeSetValuesForSync,
  syncWorkoutDraft,
} from '@/lib/graphql/sync-queue'
import { isSyncItemOwnedBy, resolveSyncQueueUserId } from '@/lib/graphql/sync-queue-owner'
import type { NhostClient } from '@nhost/nhost-js'

function nhostFor(userId: string | null) {
  return {
    getUserSession: () => (userId ? { user: { id: userId } } : null),
  } as unknown as NhostClient
}

const draft = {
  title: 'Jambes',
  startedAt: '2026-12-16T22:30:00.000Z',
  exercises: [
    {
      exerciseId: 'squat',
      sets: [
        { setIndex: 0, setType: 'normal', weightKg: 100, reps: 5, completedAt: 'x' },
      ],
    },
  ],
}

describe('sanitizeSetValuesForSync', () => {
  it('conserve des valeurs valides', () => {
    expect(
      sanitizeSetValuesForSync({ weightKg: 102.5, reps: 8, rpe: 8.5, durationSeconds: 45 }),
    ).toEqual({ weight_kg: 102.5, reps: 8, rpe: 8.5, duration_seconds: 45 })
  })

  it('accepte zéro (poids du corps, 0 rep sur échec)', () => {
    expect(sanitizeSetValuesForSync({ weightKg: 0, reps: 0 })).toMatchObject({
      weight_kg: 0,
      reps: 0,
    })
  })

  it.each([
    ['négatif', -5],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['hors NUMERIC(6,2)', 10_000],
  ])('rejette un poids %s', (_label, weightKg) => {
    expect(sanitizeSetValuesForSync({ weightKg, reps: 5 }).weight_kg).toBeNull()
  })

  it('arrondit les colonnes entières et le poids à 2 décimales', () => {
    expect(
      sanitizeSetValuesForSync({ weightKg: 60.456, reps: 7.6, durationSeconds: 29.4 }),
    ).toMatchObject({ weight_kg: 60.46, reps: 8, duration_seconds: 29 })
  })

  it('rejette un RPE hors 1–10 et des répétitions négatives', () => {
    expect(sanitizeSetValuesForSync({ weightKg: 50, reps: -1, rpe: 11 })).toMatchObject({
      reps: null,
      rpe: null,
    })
  })
})

describe('sync-queue-owner', () => {
  it('résout l’utilisateur de session ou null', () => {
    expect(resolveSyncQueueUserId(nhostFor('u1'))).toBe('u1')
    expect(resolveSyncQueueUserId(nhostFor(null))).toBeNull()
    expect(
      resolveSyncQueueUserId({
        getUserSession: () => {
          throw new Error('storage')
        },
      } as unknown as NhostClient),
    ).toBeNull()
  })

  it('n’autorise que le propriétaire (et les entrées historiques)', () => {
    expect(isSyncItemOwnedBy({ userId: 'u1' }, 'u1')).toBe(true)
    expect(isSyncItemOwnedBy({ userId: 'u1' }, 'u2')).toBe(false)
    expect(isSyncItemOwnedBy({}, 'u2')).toBe(true)
    expect(isSyncItemOwnedBy({ userId: 'u1' }, null)).toBe(false)
  })
})

describe('syncWorkoutDraft / flushSyncQueue', () => {
  beforeEach(() => {
    queue.reset()
    vi.clearAllMocks()
  })

  it('enregistre en ligne sans passer par la file', async () => {
    insert.mockResolvedValueOnce({ insert_workouts_one: { id: 'w1' } })
    await expect(syncWorkoutDraft(nhostFor('u1'), draft)).resolves.toBe('w1')
    expect(queue.rows.size).toBe(0)
    const object = insert.mock.calls[0][2].object
    expect(object.started_at).toBe(draft.startedAt)
    expect(object.workout_exercises.data[0].sets.data[0]).toMatchObject({
      weight_kg: 100,
      reps: 5,
    })
  })

  it('hors ligne : met la séance en file avec son propriétaire et lève un message', async () => {
    insert.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(syncWorkoutDraft(nhostFor('u1'), draft)).rejects.toThrow(/reportée/)
    const [item] = [...queue.rows.values()]
    expect(item).toMatchObject({ type: 'insert_workout', userId: 'u1', attempts: 0 })
  })

  it('rejoue la file une fois en ligne puis la vide', async () => {
    await enqueueWorkoutInsert({ title: 'A' }, 'u1')
    insert.mockResolvedValue({ insert_workouts_one: { id: 'w1' } })
    await expect(flushSyncQueue(nhostFor('u1'))).resolves.toBe(1)
    expect(insert).toHaveBeenCalledTimes(1)
    expect(queue.rows.size).toBe(0)
    await expect(flushSyncQueue(nhostFor('u1'))).resolves.toBe(0)
  })

  it('ne rejoue pas la séance d’un autre compte après changement d’utilisateur', async () => {
    await enqueueWorkoutInsert({ title: 'Séance de A' }, 'userA')
    insert.mockResolvedValue({ insert_workouts_one: { id: 'w' } })
    await flushSyncQueue(nhostFor('userB'))
    expect(insert).not.toHaveBeenCalled()
    expect(queue.rows.size).toBe(1)

    await flushSyncQueue(nhostFor('userA'))
    expect(insert).toHaveBeenCalledTimes(1)
  })

  it('ne rejoue rien sans session', async () => {
    await enqueueWorkoutInsert({ title: 'A' }, 'u1')
    await flushSyncQueue(nhostFor(null))
    expect(insert).not.toHaveBeenCalled()
  })

  it('flushs concurrents : chaque entrée n’est insérée qu’une fois', async () => {
    await enqueueWorkoutInsert({ title: 'A' }, 'u1')
    let resolveInsert: (value: unknown) => void = () => undefined
    insert.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveInsert = resolve
        }),
    )
    const first = flushSyncQueue(nhostFor('u1'))
    const second = flushSyncQueue(nhostFor('u1'))
    await vi.waitFor(() => expect(insert).toHaveBeenCalled())
    resolveInsert({ insert_workouts_one: { id: 'w1' } })
    await Promise.all([first, second])
    expect(insert).toHaveBeenCalledTimes(1)
    expect(queue.rows.size).toBe(0)
  })

  it('échec de rejeu : conserve l’entrée et incrémente attempts', async () => {
    await enqueueWorkoutInsert({ title: 'A' }, 'u1')
    insert.mockRejectedValue(new Error('500'))
    await flushSyncQueue(nhostFor('u1'))
    await flushSyncQueue(nhostFor('u1'))
    expect([...queue.rows.values()][0].attempts).toBe(2)
  })

  it('erreur permanente : marquée en échec et plus rejouée (RS-P1-03)', async () => {
    await enqueueWorkoutInsert({ title: 'A' }, 'u1')
    insert.mockRejectedValue(new Error('Check constraint violation. new row violates check constraint'))
    await flushSyncQueue(nhostFor('u1'))
    await flushSyncQueue(nhostFor('u1'))
    const row = [...queue.rows.values()][0]
    expect(row).toMatchObject({ failed: true, attempts: 1 })
    expect(row.lastError).toContain('violates')
    expect(insert).toHaveBeenCalledTimes(1)

    insert.mockResolvedValue({ insert_workouts_one: { id: 'w' } })
    await retryFailedWorkoutSync(nhostFor('u1'), row.id!)
    expect(queue.rows.size).toBe(0)
  })

  it('un flush terminé n’empêche pas le suivant', async () => {
    insert.mockResolvedValue({ insert_workouts_one: { id: 'w' } })
    await flushSyncQueue(nhostFor('u1'))
    await enqueueWorkoutInsert({ title: 'B' }, 'u1')
    await flushSyncQueue(nhostFor('u1'))
    expect(insert).toHaveBeenCalledTimes(1)
  })
})

describe('buildWorkoutInsertObject — cours collectif', () => {
  it('n’envoie le lien que pour un cours, et le retire si la base ne le connaît pas', () => {
    expect(buildWorkoutInsertObject(draft, 'x')).not.toHaveProperty('group_class_session_id')
    const object = buildWorkoutInsertObject({ ...draft, groupClassSessionId: 'cours' }, 'x')
    expect(object).toHaveProperty('group_class_session_id', 'cours')
    expect(
      stripUnknownWorkoutColumns(
        object,
        new Error("field 'group_class_session_id' not found in type: 'workouts_insert_input'"),
      ),
    ).not.toHaveProperty('group_class_session_id')
  })
})

describe('buildWorkoutInsertObject — coach prescription link (P0-04)', () => {
  it('persists the coach prescription id', () => {
    const object = buildWorkoutInsertObject(
      { ...draft, coachPrescriptionId: 'presc-1' },
      '2026-12-16T23:30:00.000Z',
    )
    expect(object.coach_prescription_id).toBe('presc-1')
  })

  it('defaults to null outside a prescription', () => {
    expect(buildWorkoutInsertObject(draft, '2026-12-16T23:30:00.000Z').coach_prescription_id).toBeNull()
  })

  it('strips the column when the deployed schema does not know it yet', () => {
    const object = buildWorkoutInsertObject({ ...draft, coachPrescriptionId: 'p' }, 'x')
    const stripped = stripUnknownWorkoutColumns(
      object,
      new Error("field 'coach_prescription_id' not found in type: 'workouts_insert_input'"),
    )
    expect(stripped).not.toBeNull()
    expect('coach_prescription_id' in (stripped as object)).toBe(false)
    expect(stripUnknownWorkoutColumns(object, new Error('network'))).toBeNull()
  })
})

describe('idempotent workout save (RS-P0-01)', () => {
  beforeEach(() => {
    queue.reset()
    vi.clearAllMocks()
  })

  it('sends the client id generated at session start', () => {
    const object = buildWorkoutInsertObject({ ...draft, clientId: 'c-1' }, 'x')
    expect(object).toMatchObject({ client_id: 'c-1' })
  })

  it('insert succeeded but response lost, then replay: a single workout', async () => {
    // Serveur simulé : contrainte UNIQUE (user_id, client_id).
    const serverRows: Array<{ id: string; user_id: string; client_id: string }> = []
    insert.mockImplementation(async (_nhost, _query, variables: { object: { client_id: string } }) => {
      if (serverRows.some((row) => row.client_id === variables.object.client_id)) {
        throw new Error(
          'Uniqueness violation. duplicate key value violates unique constraint "workouts_user_client_id_key"',
        )
      }
      serverRows.push({ id: `w${serverRows.length + 1}`, user_id: 'u1', client_id: variables.object.client_id })
      if (serverRows.length === 1) {
        throw new TypeError('Failed to fetch') // réponse perdue
      }
      return { insert_workouts_one: { id: serverRows.at(-1)!.id } }
    })
    plainRequest.mockImplementation(async (_nhost, _query, variables: { userId: string; clientId: string }) => ({
      workouts: serverRows
        .filter((row) => row.user_id === variables.userId && row.client_id === variables.clientId)
        .map((row) => ({ id: row.id })),
    }))

    await expect(syncWorkoutDraft(nhostFor('u1'), { ...draft, clientId: 'c-1' })).rejects.toThrow(/reportée/)
    expect(queue.rows.size).toBe(1)

    await flushSyncQueue(nhostFor('u1'))
    expect(serverRows).toHaveLength(1)
    expect(queue.rows.size).toBe(0)
    expect(plainRequest.mock.calls[0][2]).toEqual({ userId: 'u1', clientId: 'c-1' })
  })

  it('does not adopt the workout of another user with the same client id', async () => {
    insert.mockRejectedValue(
      new Error('duplicate key value violates unique constraint "workouts_user_client_id_key"'),
    )
    plainRequest.mockResolvedValue({ workouts: [] })
    await expect(syncWorkoutDraft(nhostFor('u2'), { ...draft, clientId: 'c-1' })).rejects.toThrow()
    expect(queue.rows.size).toBe(1)
  })
})

describe('classification des erreurs de file (RS-P1-03)', () => {
  it('réseau = rejouable, contrainte/permission = permanente', () => {
    expect(classifyWorkoutSyncError(new TypeError('Failed to fetch'))).toBe('retry')
    expect(classifyWorkoutSyncError(new Error('permission denied for table'))).toBe('permanent')
    expect(classifyWorkoutSyncError(new Error('violates foreign key constraint'))).toBe('permanent')
    expect(classifyWorkoutSyncError(new Error('500'))).toBe('retry')
  })

  it('après N échecs rejouables, passe en échec', () => {
    expect(nextSyncItemStateAfterError({ attempts: 0 }, new Error('500')).failed).toBe(false)
    expect(
      nextSyncItemStateAfterError({ attempts: MAX_WORKOUT_SYNC_ATTEMPTS - 1 }, new Error('500')).failed,
    ).toBe(true)
  })
})

describe('summarizePendingWorkouts (RS-P1-03)', () => {
  it("compte les séances en attente et liste les échecs de l'utilisateur", async () => {
    const { summarizePendingWorkouts } = await import('@/lib/graphql/sync-queue')
    const base = { type: 'insert_workout' as const, createdAt: '2026-12-16', attempts: 0 }
    const summary = summarizePendingWorkouts(
      [
        { ...base, id: 1, userId: 'u1', payload: '{"title":"Jambes"}' },
        { ...base, id: 2, userId: 'u1', payload: '{"title":"Dos"}', failed: true, lastError: 'x' },
        { ...base, id: 3, userId: 'u2', payload: '{}' },
        { ...base, id: 4, userId: 'u1', type: 'insert_meal_entry', payload: '{}' },
      ],
      'u1',
    )
    expect(summary.pending).toBe(1)
    expect(summary.failed).toEqual([{ id: 2, title: 'Dos', createdAt: '2026-12-16', lastError: 'x' }])
  })
})

describe('purge des entrées d’un autre compte (RS-P1-03)', () => {
  it('au-delà de 30 jours seulement', async () => {
    const { isExpiredForeignSyncItem } = await import('@/lib/graphql/sync-queue')
    const now = Date.parse('2026-12-16T00:00:00Z')
    const item = (userId: string, createdAt: string) =>
      ({ type: 'insert_workout', userId, createdAt, attempts: 0, payload: '{}' }) as const
    expect(isExpiredForeignSyncItem(item('u2', '2026-11-01T00:00:00Z'), 'u1', now)).toBe(true)
    expect(isExpiredForeignSyncItem(item('u2', '2026-12-10T00:00:00Z'), 'u1', now)).toBe(false)
    expect(isExpiredForeignSyncItem(item('u1', '2026-01-01T00:00:00Z'), 'u1', now)).toBe(false)
  })
})

describe('marqueur « séance allégée »', () => {
  const adjusted = { ...draft, clientId: 'c-1', adjustmentLevel: 'light' as const }

  it('part avec la séance, et seulement si elle est allégée', () => {
    expect(buildWorkoutInsertObject(adjusted, '2026-12-16T23:30:00.000Z')).toMatchObject({
      adjustment: { data: { level: 'light' } },
    })
    expect(buildWorkoutInsertObject(draft, '2026-12-16T23:30:00.000Z')).not.toHaveProperty('adjustment')
  })

  it.each([
    "field 'adjustment' not found in type: 'workouts_insert_input'",
    'Check constraint violation. new row violates check constraint "workout_adjustments_level_check"',
  ])('la séance est enregistrée même si le serveur refuse le marqueur (%s)', async (message) => {
    insert.mockReset()
    insert.mockRejectedValueOnce(new Error(message))
    insert.mockResolvedValueOnce({ insert_workouts_one: { id: 'w-1' } })
    await expect(syncWorkoutDraft(nhostFor('u-1'), adjusted)).resolves.toBe('w-1')
    expect(insert.mock.calls[0]![2].object).toHaveProperty('adjustment')
    expect(insert.mock.calls[1]![2].object).not.toHaveProperty('adjustment')
    expect(insert.mock.calls[1]![2].object).toMatchObject({ client_id: 'c-1' })
  })

  it('hors ligne, la file garde le marqueur', async () => {
    queue.reset()
    insert.mockReset()
    insert.mockRejectedValueOnce(new Error('Failed to fetch'))
    await expect(syncWorkoutDraft(nhostFor('u-1'), adjusted)).rejects.toThrow()
    expect(JSON.parse([...queue.rows.values()][0]!.payload)).toMatchObject({ adjustment: { data: { level: 'light' } } })
  })
})
