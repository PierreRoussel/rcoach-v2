import { existsSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { AEO_HOWTOS } from '@/content/marketing/aeo'

import {
  ANDROID_PACKAGE_ID,
  PLAY_STORE_URL,
  SITE_DEFAULT_DESCRIPTION,
  SITE_DEFAULT_OG_IMAGE,
  MARKETING_PHONE_SHOTS,
  SITE_NAME,
  absoluteUrl,
  knownOgImageSize,
  marketingPhoneShotSrc,
} from './site'
import { PREMIUM_PLAN } from '@/lib/subscription/plans'

import { howToJsonLd, softwareApplicationJsonLd } from './json-ld'

describe('seo site constants', () => {
  it('points Play Store to the production Android package', () => {
    expect(ANDROID_PACKAGE_ID).toBe('com.rcoach.app')
    expect(PLAY_STORE_URL).toBe(
      'https://play.google.com/store/apps/details?id=com.rcoach.app',
    )
  })

  it('keeps a French AEO-oriented default description', () => {
    expect(SITE_NAME).toBe('RCoach')
    expect(SITE_DEFAULT_DESCRIPTION.toLowerCase()).toMatch(/macros/)
    expect(SITE_DEFAULT_DESCRIPTION.toLowerCase()).toMatch(/poids|séances|gratuit/)
  })

  it('builds absolute URLs from site origin', () => {
    expect(absoluteUrl('/marketing/phone-home.png')).toMatch(
      /\/marketing\/phone-home\.png$/,
    )
    expect(absoluteUrl('/llms.txt')).toMatch(/\/llms\.txt$/)
  })
})

describe('softwareApplicationJsonLd', () => {
  it('exposes Play Store install URL and free offer for answer engines', () => {
    const json = softwareApplicationJsonLd()
    expect(json.installUrl).toBe(PLAY_STORE_URL)
    expect(json.downloadUrl).toBe(PLAY_STORE_URL)
    expect(json.operatingSystem).toMatch(/Android/)
    expect(json.name).toBe(SITE_NAME)
    expect(json.offers[0].price).toBe('0')
    expect(json.featureList.length).toBeGreaterThan(3)
    expect(json.sameAs).toContain(PLAY_STORE_URL)
  })
})

describe('softwareApplicationJsonLd offers', () => {
  it('publishes the Premium prices shown on the pricing page', () => {
    const [, monthly, annual] = softwareApplicationJsonLd().offers
    expect(monthly).toMatchObject({
      price: (PREMIUM_PLAN.monthlyPriceCents / 100).toFixed(2),
      priceCurrency: 'EUR',
    })
    expect(annual).toMatchObject({
      price: (PREMIUM_PLAN.annualPriceCents / 100).toFixed(2),
      priceCurrency: 'EUR',
    })
  })
})

describe('share image', () => {
  it('uses a raster default image (social networks do not render SVG)', () => {
    expect(SITE_DEFAULT_OG_IMAGE).toMatch(/\.png$/)
    expect(existsSync(path.join(process.cwd(), 'public', SITE_DEFAULT_OG_IMAGE))).toBe(true)
  })
})

describe('howToJsonLd', () => {
  it('maps AEO HowTo steps to schema.org HowTo', () => {
    const howto = AEO_HOWTOS[0]
    const json = howToJsonLd(howto)
    expect(json['@type']).toBe('HowTo')
    expect(json.name).toBe(howto.name)
    expect(json.step).toHaveLength(howto.steps.length)
    expect(json.step[0]).toMatchObject({
      '@type': 'HowToStep',
      position: 1,
      name: howto.steps[0].name,
      text: howto.steps[0].text,
    })
  })
})

describe('marketing phone shots', () => {
  it('serves the Crème capture in light mode and Obsidienne in dark mode', () => {
    const home = MARKETING_PHONE_SHOTS[0]
    expect(marketingPhoneShotSrc(home, 'light')).toBe('/marketing/phone-home-light.webp')
    expect(marketingPhoneShotSrc(home, 'dark')).toBe('/marketing/phone-home.webp')
  })

  it('ships a light and a dark WebP for every shot', () => {
    for (const shot of MARKETING_PHONE_SHOTS) {
      expect(shot.srcLight).not.toBe(shot.src)
      for (const src of [shot.src, shot.srcLight]) {
        expect(existsSync(path.join(process.cwd(), 'public', src)), src).toBe(true)
      }
    }
  })
})

describe('knownOgImageSize', () => {
  it('declares 1200×630 for the default image and blog covers only', () => {
    expect(knownOgImageSize(SITE_DEFAULT_OG_IMAGE)).toEqual({ width: 1200, height: 630 })
    expect(knownOgImageSize('/blog/covers/x.webp')).toEqual({ width: 1200, height: 630 })
    expect(knownOgImageSize('https://cdn.example/poster.jpg')).toBeNull()
  })
})
