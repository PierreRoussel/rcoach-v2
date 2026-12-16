import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createSchemaFlag,
  reprobeSchemaFlags,
  SCHEMA_FLAG_REPROBE_MS,
  setSchemaFlagClock,
} from '@/lib/graphql/schema-fallback-reprobe'

afterEach(() => {
  setSchemaFlagClock(null)
  vi.useRealTimers()
})

describe('schema flags', () => {
  it('false remis à revérifier au premier plan', () => {
    const flag = createSchemaFlag()
    flag.mark(false)
    expect(flag.isAvailable()).toBe(false)
    reprobeSchemaFlags()
    expect(flag.peek()).toBeNull()
    expect(flag.isAvailable()).toBe(true)
  })

  it('false expiré après 10 min', () => {
    let now = 0
    setSchemaFlagClock(() => now)
    const flag = createSchemaFlag()
    flag.mark(false)
    now = SCHEMA_FLAG_REPROBE_MS - 1
    expect(flag.isAvailable()).toBe(false)
    now = SCHEMA_FLAG_REPROBE_MS
    expect(flag.isAvailable()).toBe(true)
  })

  it('true jamais remis à null', () => {
    const flag = createSchemaFlag()
    flag.mark(true)
    reprobeSchemaFlags()
    expect(flag.peek()).toBe(true)
  })

  it('bascule false → true prévient onRecover', () => {
    const onRecover = vi.fn()
    const onReprobe = vi.fn()
    const flag = createSchemaFlag({ onRecover, onReprobe })
    flag.mark(true)
    expect(onRecover).not.toHaveBeenCalled()
    flag.mark(false)
    reprobeSchemaFlags()
    expect(onReprobe).toHaveBeenCalledTimes(1)
    flag.mark(true)
    expect(onRecover).toHaveBeenCalledTimes(1)
  })

  it('onReprobe déclenché par minuterie après 10 min', () => {
    vi.useFakeTimers()
    const onReprobe = vi.fn()
    const flag = createSchemaFlag({ onReprobe })
    flag.mark(false)
    vi.advanceTimersByTime(SCHEMA_FLAG_REPROBE_MS)
    expect(onReprobe).toHaveBeenCalledTimes(1)
    expect(flag.peek()).toBeNull()
  })
})
