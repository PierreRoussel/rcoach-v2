import { describe, expect, it } from 'vitest'

import { lastLoadsForLine, type LastLoadsRow } from '@/lib/workout/last-loads'

const row = (startedAt: string, equipment: string, sets: LastLoadsRow['sets']): LastLoadsRow => ({
  exercise_id: 'bench',
  equipment,
  workout: { id: startedAt, started_at: startedAt },
  sets,
})
const work = { set_type: 'normal', weight_kg: '80', reps: 8 }
const warmup = { set_type: 'warmup', weight_kg: 40, reps: 10 }

describe('lastLoadsForLine', () => {
  it('prend la séance la plus récente avec des séries de travail sur le même appareil', () => {
    const rows = [
      row('2026-12-20', 'barbell', [warmup]),
      row('2026-12-18', 'dumbbell', [work]),
      row('2026-12-15', 'barbell', [warmup, work]),
    ]
    const last = lastLoadsForLine(rows, { exerciseId: 'bench', equipment: 'barbell' })
    expect(last?.startedAt).toBe('2026-12-15')
    expect(last?.sets).toHaveLength(1)
    expect(last?.sets[0]).toMatchObject({ weightKg: 80, reps: 8 })
  })

  it('renvoie null sans historique', () => {
    expect(lastLoadsForLine([], { exerciseId: 'bench', equipment: null })).toBeNull()
  })
})
