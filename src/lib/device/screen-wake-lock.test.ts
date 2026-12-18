import { describe, expect, it, vi } from 'vitest'

import {
  holdScreenWakeLock,
  isScreenWakeLockSupported,
} from '@/lib/device/screen-wake-lock'

function createSentinel() {
  const sentinel = {
    released: false,
    release: vi.fn(async () => {
      sentinel.released = true
    }),
  }
  return sentinel
}

function createDoc(initial: DocumentVisibilityState = 'visible') {
  const listeners = new Set<() => void>()
  return {
    visibilityState: initial,
    addEventListener: vi.fn((_type: string, listener: () => void) => listeners.add(listener)),
    removeEventListener: vi.fn((_type: string, listener: () => void) =>
      listeners.delete(listener),
    ),
    fire() {
      listeners.forEach((listener) => listener())
    },
    listeners,
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('screen wake lock', () => {
  it('ne fait rien sans API', () => {
    expect(isScreenWakeLockSupported({})).toBe(false)
    const release = holdScreenWakeLock({}, createDoc())
    expect(() => release()).not.toThrow()
  })

  it('acquiert puis relâche au démontage', async () => {
    const sentinel = createSentinel()
    const request = vi.fn(async () => sentinel)
    const doc = createDoc()
    const release = holdScreenWakeLock({ wakeLock: { request } }, doc)
    await flush()
    expect(request).toHaveBeenCalledWith('screen')

    release()
    expect(sentinel.release).toHaveBeenCalled()
    expect(doc.listeners.size).toBe(0)
    release()
    expect(sentinel.release).toHaveBeenCalledTimes(1)
  })

  it('reprend le verrou au retour au premier plan', async () => {
    const first = createSentinel()
    const second = createSentinel()
    const request = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second)
    const doc = createDoc()
    holdScreenWakeLock({ wakeLock: { request } }, doc)
    await flush()

    // Le navigateur relâche le verrou quand la page est masquée.
    first.released = true
    doc.visibilityState = 'hidden'
    doc.fire()
    await flush()
    expect(request).toHaveBeenCalledTimes(1)

    doc.visibilityState = 'visible'
    doc.fire()
    await flush()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('ignore un refus et relâche un verrou arrivé après le démontage', async () => {
    const refused = holdScreenWakeLock(
      { wakeLock: { request: vi.fn().mockRejectedValue(new Error('NotAllowedError')) } },
      createDoc(),
    )
    await flush()
    refused()

    const late = createSentinel()
    let resolveRequest: (value: typeof late) => void = () => {}
    const request = vi.fn(
      () => new Promise<typeof late>((resolve) => (resolveRequest = resolve)),
    )
    const release = holdScreenWakeLock({ wakeLock: { request } }, createDoc())
    release()
    resolveRequest(late)
    await flush()
    expect(late.release).toHaveBeenCalled()
  })

  it("n'acquiert pas si la page est masquée au départ", async () => {
    const request = vi.fn(async () => createSentinel())
    holdScreenWakeLock({ wakeLock: { request } }, createDoc('hidden'))
    await flush()
    expect(request).not.toHaveBeenCalled()
  })

  it('reprend le verrou si le retour au premier plan arrive pendant une requête qui échoue (F4)', async () => {
    const sentinel = createSentinel()
    let rejectFirst: (error: Error) => void = () => {}
    const request = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectFirst = reject
          }),
      )
      .mockResolvedValueOnce(sentinel)
    const doc = createDoc()
    const release = holdScreenWakeLock({ wakeLock: { request } }, doc)

    doc.fire()
    expect(request).toHaveBeenCalledTimes(1)

    rejectFirst(new Error('NotAllowedError'))
    await flush()
    await flush()
    expect(request).toHaveBeenCalledTimes(2)
    release()
    expect(sentinel.release).toHaveBeenCalled()
  })

  it('ne relance pas sans retour au premier plan pendant la requête', async () => {
    const request = vi.fn().mockRejectedValueOnce(new Error('NotAllowedError'))
    holdScreenWakeLock({ wakeLock: { request } }, createDoc())
    await flush()
    await flush()
    expect(request).toHaveBeenCalledTimes(1)
  })
})
