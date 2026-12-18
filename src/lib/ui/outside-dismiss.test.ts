import { describe, expect, it, vi } from 'vitest'

import { guardOutsideDismiss, isPointerDownFromOtherLayer } from './outside-dismiss'

function element({ connected = true, inLayer = false } = {}) {
  return {
    isConnected: connected,
    closest: vi.fn((selector: string) => (inLayer && selector.includes('dialog') ? {} : null)),
  }
}

function outsideEvent(target: unknown) {
  const event = {
    target,
    defaultPrevented: false,
    preventDefault: vi.fn(() => {
      event.defaultPrevented = true
    }),
  }
  return event as typeof event & { target: EventTarget | null }
}

describe('isPointerDownFromOtherLayer', () => {
  it('vrai pour un élément d’une autre couche modale', () => {
    expect(isPointerDownFromOtherLayer(element({ inLayer: true }))).toBe(true)
  })

  it('vrai pour un élément retiré du DOM pendant le clic (couche du dessus fermée)', () => {
    expect(isPointerDownFromOtherLayer(element({ connected: false }))).toBe(true)
  })

  it('faux pour un vrai clic extérieur (fond, page)', () => {
    expect(isPointerDownFromOtherLayer(element())).toBe(false)
    expect(isPointerDownFromOtherLayer(null)).toBe(false)
  })
})

describe('guardOutsideDismiss', () => {
  it('empêche la fermeture quand l’appui vient d’une autre couche', () => {
    const handler = vi.fn()
    const event = outsideEvent(element({ connected: false }))

    guardOutsideDismiss(handler)(event)

    expect(handler).toHaveBeenCalledWith(event)
    expect(event.preventDefault).toHaveBeenCalledOnce()
  })

  it('laisse fermer sur un clic extérieur', () => {
    const event = outsideEvent(element())

    guardOutsideDismiss()(event)

    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it('respecte un preventDefault du gestionnaire appelant', () => {
    const event = outsideEvent(element({ inLayer: true }))

    guardOutsideDismiss((current: typeof event) => current.preventDefault())(event)

    expect(event.preventDefault).toHaveBeenCalledOnce()
  })
})
