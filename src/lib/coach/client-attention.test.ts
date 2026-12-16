import { describe, expect, it } from 'vitest'

import { clientsNeedingAttention } from './client-attention'

describe('clientsNeedingAttention (P2-09)', () => {
  it('liste les clients actifs inactifs depuis 7 jours, jamais actifs en premier', () => {
    const now = new Date('2026-12-16T12:00:00Z')
    const result = clientsNeedingAttention(
      [
        { athlete_id: 'a', status: 'active', athlete: { display_name: 'Ana' } },
        { athlete_id: 'b', status: 'active', athlete: { display_name: 'Bob' } },
        { athlete_id: 'c', status: 'active', athlete: { display_name: 'Cid' } },
        { athlete_id: 'd', status: 'archived', athlete: { display_name: 'Dan' } },
      ],
      [
        { started_at: '2026-12-15T10:00:00Z', user_id: 'a' },
        { started_at: '2026-12-01T10:00:00Z', user_id: 'b' },
      ],
      now,
    )
    expect(result.map((client) => [client.name, client.daysSince])).toEqual([
      ['Cid', null],
      ['Bob', 15],
    ])
  })

  it("garde la plus récente si plusieurs lignes par athlète (pas de troncature globale)", () => {
    const now = new Date('2026-12-16T12:00:00Z')
    const result = clientsNeedingAttention(
      [{ athlete_id: 'a', status: 'active', athlete: { display_name: 'Ana' } }],
      [
        { started_at: '2026-11-01T10:00:00Z', user_id: 'a' },
        { started_at: '2026-12-14T10:00:00Z', user_id: 'a' },
      ],
      now,
    )
    expect(result).toEqual([])
  })
})
