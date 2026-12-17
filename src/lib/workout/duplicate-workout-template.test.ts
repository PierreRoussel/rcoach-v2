import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: string[] = []
vi.mock('@/lib/workout/insert-workout-template', () => ({
  insertWorkoutTemplateWithFallbacks: vi.fn(async () => {
    calls.push('insert-template')
    return { id: 'tpl-1', name: 'A' }
  }),
}))
const insertExercises = vi.fn(async () => {
  calls.push('insert-exercises')
})
vi.mock('@/lib/workout/insert-template-exercises', () => ({
  insertTemplateExercises: (...args: unknown[]) => insertExercises(...(args as [])),
}))
vi.mock('@/lib/graphql/request', () => ({
  graphqlRequest: vi.fn(async (_nhost: unknown, query: string) => {
    calls.push(query.includes('delete_workout_templates') ? 'delete' : 'other')
    return {}
  }),
}))

import { duplicateWorkoutTemplate } from './duplicate-workout-template'

const base = {
  name: 'A',
  defaultRestSeconds: 90,
  sessionMode: 'circuit' as const,
  emomIntervalSeconds: 60,
  emomTotalMinutes: 12,
  exercises: [{}] as never,
}

describe('duplicateWorkoutTemplate — rollback (P1-10)', () => {
  beforeEach(() => {
    calls.length = 0
    insertExercises.mockClear()
  })

  it('erreur sur les lignes → modèle supprimé', async () => {
    insertExercises.mockRejectedValueOnce(new Error('boom'))
    await expect(duplicateWorkoutTemplate({} as never, base)).rejects.toThrow()
    expect(calls).toEqual(['insert-template', 'delete'])
  })

  it('erreur sur le passage en scope coach → modèle supprimé', async () => {
    const finalize = vi.fn(async () => {
      throw new Error('scope refusé')
    })
    await expect(duplicateWorkoutTemplate({} as never, { ...base, finalize })).rejects.toThrow()
    expect(finalize).toHaveBeenCalledWith('tpl-1')
    expect(calls).toEqual(['insert-template', 'insert-exercises', 'delete'])
  })

  it('succès → aucune suppression', async () => {
    const finalize = vi.fn(async () => undefined)
    await duplicateWorkoutTemplate({} as never, { ...base, finalize })
    expect(calls).not.toContain('delete')
  })
})
