import { describe, expect, it } from 'vitest'

import { buildAppFunnelRows } from './app-funnel'

describe('buildAppFunnelRows', () => {
  it('additionne les jours et rapporte chaque étape aux premières ouvertures', () => {
    const rows = buildAppFunnelRows([
      { platform: 'android', step: 'first_open', count: 6 },
      { platform: 'android', step: 'first_open', count: 4 },
      { platform: 'android', step: 'signed_in', count: 3 },
      { platform: 'web', step: 'first_open', count: 2 },
    ])
    expect(rows[0]).toMatchObject({ step: 'first_open', android: '10', web: '2' })
    expect(rows.find((row) => row.step === 'signed_in')).toMatchObject({ android: '3 (30 %)', web: '0 (0 %)' })
  })

  it('sans ouverture, affiche le nombre sans pourcentage', () => {
    expect(buildAppFunnelRows([]).every((row) => row.android === '0')).toBe(true)
  })
})
