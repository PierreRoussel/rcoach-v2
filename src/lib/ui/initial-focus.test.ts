import { describe, expect, it, vi } from 'vitest'

import { focusOnOpen } from './initial-focus'

describe('focusOnOpen', () => {
  it('focalise la cible et empêche le focus par défaut de Radix', () => {
    const focus = vi.fn()
    const preventDefault = vi.fn()

    focusOnOpen({ current: { focus } })({ preventDefault })

    expect(preventDefault).toHaveBeenCalledOnce()
    expect(focus).toHaveBeenCalledOnce()
  })

  it('laisse le comportement par défaut quand la cible n’est pas montée', () => {
    const preventDefault = vi.fn()

    focusOnOpen({ current: null })({ preventDefault })

    expect(preventDefault).not.toHaveBeenCalled()
  })
})
