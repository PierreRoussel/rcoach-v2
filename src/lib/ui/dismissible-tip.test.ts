import { describe, expect, it } from 'vitest'

import { dismissTip, isTipDismissed, tipStorageKey } from '@/lib/ui/dismissible-tip'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe('dismissible-tip', () => {
  it('clé par conseil et par utilisateur', () => {
    expect(tipStorageKey('meal-swipe-delete', 'u1')).toBe('rcoach:tip:meal-swipe-delete:u1')
  })

  it('affiché puis masqué après « Compris », sans toucher un autre compte', () => {
    const storage = memoryStorage()
    expect(isTipDismissed('meal-swipe-delete', 'u1', storage)).toBe(false)
    dismissTip('meal-swipe-delete', 'u1', storage)
    expect(isTipDismissed('meal-swipe-delete', 'u1', storage)).toBe(true)
    expect(isTipDismissed('meal-swipe-delete', 'u2', storage)).toBe(false)
    expect(isTipDismissed('workout-reorder-set-options', 'u1', storage)).toBe(false)
  })

  it('masqué sans utilisateur ou sans stockage', () => {
    expect(isTipDismissed('meal-swipe-delete', null, memoryStorage())).toBe(true)
    expect(isTipDismissed('meal-swipe-delete', 'u1', null)).toBe(true)
  })

  it('stockage en erreur : pas d’exception', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(isTipDismissed('meal-swipe-delete', 'u1', broken)).toBe(true)
    expect(() => dismissTip('meal-swipe-delete', 'u1', broken)).not.toThrow()
  })
})
