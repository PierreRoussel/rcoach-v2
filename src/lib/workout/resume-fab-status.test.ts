import { describe, expect, it } from 'vitest'

import { describeResumeFabStatus } from '@/lib/workout/resume-fab-status'

describe('describeResumeFabStatus', () => {
  it('affiche le décompte pendant le repos', () => {
    expect(
      describeResumeFabStatus({
        sessionLabel: 'Push',
        elapsed: '12:04',
        isResting: true,
        restSecondsLeft: 45,
      }),
    ).toEqual({
      detail: 'Repos 0:45',
      resting: true,
      ariaLabel: 'Reprendre Push, repos : 45 s restantes',
    })
  })

  it('affiche la durée de séance hors repos (ou repos écoulé)', () => {
    const base = { sessionLabel: 'Push', elapsed: '12:04' }
    expect(describeResumeFabStatus({ ...base, isResting: false, restSecondsLeft: 0 })).toEqual({
      detail: '12:04',
      resting: false,
      ariaLabel: 'Reprendre Push',
    })
    expect(describeResumeFabStatus({ ...base, isResting: true, restSecondsLeft: 0 }).resting).toBe(false)
  })

  it('minutes au-delà de 60 s', () => {
    expect(
      describeResumeFabStatus({ sessionLabel: 'X', elapsed: null, isResting: true, restSecondsLeft: 125 })
        .detail,
    ).toBe('Repos 2:05')
  })
})
