import { afterEach, describe, expect, it, vi } from 'vitest'

import { openDialogAfterMenuClose } from '@/lib/router/dialog-navigation'

describe('openDialogAfterMenuClose', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('ferme le menu puis ouvre le dialogue au frame suivant', () => {
    const raf = vi.fn((cb: FrameRequestCallback) => {
      cb(0)
      return 1
    })
    vi.stubGlobal('window', { requestAnimationFrame: raf })

    const setMenuOpen = vi.fn()
    const setDialogOpen = vi.fn()

    openDialogAfterMenuClose(setMenuOpen, setDialogOpen)

    expect(setMenuOpen).toHaveBeenCalledWith(false)
    expect(raf).toHaveBeenCalledOnce()
    expect(setDialogOpen).toHaveBeenCalledWith(true)
  })
})
