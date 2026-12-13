import { describe, expect, it } from 'vitest'

import {
  buildAndroidVerifyCustomSchemeUrl,
  buildAndroidVerifyIntentUrl,
  isAndroidUserAgent,
  isIosUserAgent,
  isNativeStoreUserAgent,
  RCOACH_ANDROID_PACKAGE,
} from './android-verify-open'

describe('android-verify-open', () => {
  it('builds a custom-scheme verify URL with flow', () => {
    expect(buildAndroidVerifyCustomSchemeUrl({ code: 'abc', flow: 'signup' })).toBe(
      'com.rcoach.app://auth/verify?code=abc&flow=signup',
    )
  })

  it('builds an intent:// URL pinned to the Android package', () => {
    const url = buildAndroidVerifyIntentUrl({ code: 'xyz', flow: 'reset' })
    expect(url.startsWith('intent://rcoach.fr/auth/verify?')).toBe(true)
    expect(url).toContain('code=xyz')
    expect(url).toContain('flow=reset')
    expect(url).toContain(`package=${RCOACH_ANDROID_PACKAGE}`)
    expect(url).toContain('scheme=https')
  })

  it('detects Android user agents', () => {
    expect(isAndroidUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe(true)
    expect(isAndroidUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe(false)
  })

  it('detects iOS user agents for Universal Link fallback', () => {
    expect(isIosUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(true)
    expect(isNativeStoreUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(
      true,
    )
    expect(isIosUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe(false)
  })
})
