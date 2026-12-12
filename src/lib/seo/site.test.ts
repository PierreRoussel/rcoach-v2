import { describe, expect, it } from 'vitest'

import {
  ANDROID_PACKAGE_ID,
  PLAY_STORE_URL,
  SITE_DEFAULT_DESCRIPTION,
  SITE_NAME,
  absoluteUrl,
} from './site'
import { softwareApplicationJsonLd } from './json-ld'

describe('seo site constants', () => {
  it('points Play Store to the production Android package', () => {
    expect(ANDROID_PACKAGE_ID).toBe('com.rcoach.app')
    expect(PLAY_STORE_URL).toBe(
      'https://play.google.com/store/apps/details?id=com.rcoach.app',
    )
  })

  it('keeps a French musculation-oriented default description', () => {
    expect(SITE_NAME).toBe('RCoach')
    expect(SITE_DEFAULT_DESCRIPTION.toLowerCase()).toMatch(/musculation|macros|séances/)
  })

  it('builds absolute URLs from site origin', () => {
    expect(absoluteUrl('/marketing/phone-home.png')).toMatch(
      /\/marketing\/phone-home\.png$/,
    )
  })
})

describe('softwareApplicationJsonLd', () => {
  it('exposes Play Store install URL for Android', () => {
    const json = softwareApplicationJsonLd()
    expect(json.installUrl).toBe(PLAY_STORE_URL)
    expect(json.operatingSystem).toMatch(/Android/)
    expect(json.name).toBe(SITE_NAME)
  })
})
