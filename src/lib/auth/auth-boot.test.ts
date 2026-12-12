import { afterEach, describe, expect, it } from 'vitest'

import {
  markAuthBootReady,
  resetAuthBootForTests,
  waitForAuthBoot,
} from '@/lib/auth/auth-boot'

describe('auth-boot', () => {
  afterEach(() => {
    resetAuthBootForTests()
  })

  it('resolves waiters only after markAuthBootReady', async () => {
    let settled = false
    const waiting = waitForAuthBoot().then(() => {
      settled = true
    })

    await Promise.resolve()
    expect(settled).toBe(false)

    markAuthBootReady()
    await waiting
    expect(settled).toBe(true)
  })

  it('resolves immediately when already ready', async () => {
    markAuthBootReady()
    await expect(waitForAuthBoot()).resolves.toBeUndefined()
  })

  it('is idempotent when marked ready twice', async () => {
    markAuthBootReady()
    markAuthBootReady()
    await expect(waitForAuthBoot()).resolves.toBeUndefined()
  })
})
