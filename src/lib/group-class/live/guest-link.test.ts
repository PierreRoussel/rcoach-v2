import { beforeEach, describe, expect, it, vi } from 'vitest'

import { forgetGuestToken, guestTokenFromHash, readGuestToken, saveGuestToken } from '@/lib/group-class/live/guest-link'

const TOKEN = 'abcdefghijklmnop0123'

describe('lien personnel d’un invité', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    })
    return () => vi.unstubAllGlobals()
  })

  it('ne lit qu’un jeton bien formé, après le #', () => {
    expect(guestTokenFromHash(`#i=${TOKEN}`)).toBe(TOKEN)
    expect(guestTokenFromHash('#i=court')).toBeNull()
    expect(guestTokenFromHash(`#i=<script>${TOKEN}`)).toBeNull()
    expect(guestTokenFromHash('')).toBeNull()
  })

  it('garde un jeton par séance, dix au plus, et l’oublie', () => {
    for (let index = 0; index < 12; index += 1) saveGuestToken(`s${index}`, `${TOKEN}${index}`)
    expect(readGuestToken('s11')).toBe(`${TOKEN}11`)
    expect(readGuestToken('s1')).toBeNull()
    saveGuestToken('s11', TOKEN)
    expect(readGuestToken('s11')).toBe(TOKEN)
    forgetGuestToken('s11')
    expect(readGuestToken('s11')).toBeNull()
  })

  it('survit à un stockage bloqué ou abîmé', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{', setItem: () => { throw new Error('bloqué') } })
    expect(readGuestToken('s1')).toBeNull()
    expect(() => saveGuestToken('s1', TOKEN)).not.toThrow()
  })
})
