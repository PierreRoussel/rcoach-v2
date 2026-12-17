import { describe, expect, it } from 'vitest'

import { describeFinishConfirmation } from '@/lib/workout/finish-confirmation'

describe('describeFinishConfirmation', () => {
  it('sans série restante : pas d’avertissement', () => {
    expect(describeFinishConfirmation(4, 4)).toEqual({
      saved: 'Votre séance sera enregistrée avec les séries validées (4 séries).',
      remaining: 0,
      warning: null,
    })
  })

  it('accorde au singulier', () => {
    const result = describeFinishConfirmation(1, 2)
    expect(result.saved).toContain('(1 série)')
    expect(result.warning).toBe('Il reste 1 série non validée : elle ne sera pas enregistrée.')
  })

  it('compte les séries restantes au pluriel', () => {
    expect(describeFinishConfirmation(2, 5).warning).toBe(
      'Il reste 3 séries non validées : elles ne seront pas enregistrées.',
    )
  })

  it('ne descend jamais sous zéro', () => {
    expect(describeFinishConfirmation(6, 4).remaining).toBe(0)
  })
})
