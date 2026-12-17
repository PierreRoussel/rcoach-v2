import { describe, expect, it } from 'vitest'

import { clientPrescriptionRows } from '@/lib/coach/client-prescriptions'

describe('clientPrescriptionRows (P1-03)', () => {
  it('keeps the client prescriptions and attaches completion dates', () => {
    const rows = clientPrescriptionRows(
      [
        { id: 'p1', title: 'A', athlete_id: 'ath', updated_at: '2026-12-01' },
        { id: 'p2', title: 'B', athlete_id: 'other', updated_at: '2026-12-02' },
        { id: 'p3', title: 'C', athlete_id: 'ath', updated_at: '2026-12-03' },
      ],
      'ath',
      [{ prescriptionId: 'p1', title: 'A', workoutId: 'w', completedAt: '2026-12-05' }],
    )
    expect(rows.map((row) => [row.id, row.completedAt])).toEqual([
      ['p3', null],
      ['p1', '2026-12-05'],
    ])
  })
})
