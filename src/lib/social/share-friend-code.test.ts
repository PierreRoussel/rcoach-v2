import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }))
vi.mock('@capacitor/share', () => ({ Share: { share: vi.fn() } }))

import {
  buildFriendCodeShareText,
  canShareText,
  isShareCancelled,
  shareFriendCode,
} from '@/lib/social/share-friend-code'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('share-friend-code', () => {
  it('construit un texte FR avec le code', () => {
    expect(buildFriendCodeShareText('RCOACH-ABC123')).toContain('RCOACH-ABC123')
  })

  it('reconnaît une annulation', () => {
    const abort = new Error('x')
    abort.name = 'AbortError'
    expect(isShareCancelled(abort)).toBe(true)
    expect(isShareCancelled(new Error('Share canceled'))).toBe(true)
    expect(isShareCancelled(new Error('boom'))).toBe(false)
    expect(isShareCancelled('x')).toBe(false)
  })

  it('utilise Web Share quand disponible', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share })
    expect(canShareText()).toBe(true)
    await expect(shareFriendCode('RCOACH-ABC123')).resolves.toBe('shared')
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringContaining('RCOACH-ABC123') }),
    )
  })

  it('renvoie cancelled si la feuille est fermée, propage les vraies erreurs', async () => {
    const abort = new Error('x')
    abort.name = 'AbortError'
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(abort) })
    await expect(shareFriendCode('C')).resolves.toBe('cancelled')
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(new Error('boom')) })
    await expect(shareFriendCode('C')).rejects.toThrow('boom')
  })

  it('renvoie unsupported sans API de partage', async () => {
    vi.stubGlobal('navigator', {})
    expect(canShareText()).toBe(false)
    await expect(shareFriendCode('C')).resolves.toBe('unsupported')
  })
})
