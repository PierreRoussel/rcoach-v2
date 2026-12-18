import { describe, expect, it, vi } from 'vitest'

import { silenceSkippedTransition } from '@/lib/router/view-transition-guard'

describe('silenceSkippedTransition', () => {
  it('handles every rejected promise of a skipped transition', async () => {
    const onUnhandled = vi.fn()
    process.on('unhandledRejection', onUnhandled)
    const skipped = () => Promise.reject(new DOMException('Transition was skipped', 'AbortError'))
    silenceSkippedTransition({
      ready: skipped(),
      updateCallbackDone: skipped(),
      finished: skipped(),
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    process.off('unhandledRejection', onUnhandled)
    expect(onUnhandled).not.toHaveBeenCalled()
  })

  it('ignores a missing transition', () => {
    expect(() => silenceSkippedTransition(undefined)).not.toThrow()
  })
})
