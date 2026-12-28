import { describe, expect, it } from 'vitest'

import { parseFunnelEvent, readClientAddress } from './handler'

describe('parseFunnelEvent', () => {
  it('accepte une étape connue, en objet ou en JSON', () => {
    const event = { step: 'first_open', platform: 'android' }
    expect(parseFunnelEvent(event)).toEqual(event)
    expect(parseFunnelEvent(JSON.stringify(event))).toEqual(event)
  })

  it('ne garde aucun champ supplémentaire', () => {
    expect(parseFunnelEvent({ step: 'signed_in', platform: 'web', userId: 'x' })).toEqual({
      step: 'signed_in',
      platform: 'web',
    })
  })

  it.each([null, 'pas du json', {}, { step: 'autre', platform: 'web' }, { step: 'first_open', platform: 'ios' }])(
    'refuse %j',
    (body) => {
      expect(parseFunnelEvent(body)).toBeNull()
    },
  )
})

describe('readClientAddress', () => {
  it('prend la première adresse transmise', () => {
    expect(readClientAddress({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' })).toBe('1.2.3.4')
    expect(readClientAddress({})).toBe('unknown')
  })
})
