import { describe, expect, it, vi } from 'vitest'

import { createSessionUserTransitionTracker } from '@/lib/auth/session-user-transition'

describe('createSessionUserTransitionTracker (RS-P1-02)', () => {
  it('ignores boot and token refreshes of the same user', () => {
    const onGone = vi.fn()
    const track = createSessionUserTransitionTracker(onGone)
    track(null)
    track('a')
    track('a')
    expect(onGone).not.toHaveBeenCalled()
  })

  it('fires when the session expires (user → null)', () => {
    const onGone = vi.fn()
    const track = createSessionUserTransitionTracker(onGone)
    track('a')
    track(null)
    expect(onGone).toHaveBeenCalledWith('a')
  })

  it('fires when another account signs in from another tab', () => {
    const onGone = vi.fn()
    const track = createSessionUserTransitionTracker(onGone)
    track('a')
    track('b')
    expect(onGone).toHaveBeenCalledWith('a')
  })
})
