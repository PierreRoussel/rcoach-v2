import { describe, expect, it } from 'vitest'

import { markWeekRecapSeen, resolveWeekRecapCard } from '@/lib/stats/week-recap-card'

const USER = 'user-1'
const day = (date: number, hours = 9) => new Date(2026, 11, date, hours)

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    values,
    get: () => ({
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    }),
  }
}

describe('carte « Votre semaine est prête »', () => {
  it.each([
    ['dimanche', day(27, 23), null],
    ['lundi 0 h', day(28, 0), '2026-12-21'],
    ['mercredi 23 h', day(30, 23), '2026-12-21'],
    ['jeudi', day(31, 0), null],
  ])('%s', (_label, now, expected) => {
    expect(resolveWeekRecapCard(now, USER, memoryStorage().get)?.startKey ?? null).toBe(expected)
  })

  it('déjà vue : masquée jusqu’au lundi suivant, pour ce compte seulement', () => {
    const storage = memoryStorage()
    markWeekRecapSeen(resolveWeekRecapCard(day(28), USER, storage.get)!, USER, storage.get)
    expect([...storage.values]).toEqual([['rcoach:week-recap-seen:user-1', '2026-12-21']])
    expect(resolveWeekRecapCard(day(30), USER, storage.get)).toBeNull()
    expect(resolveWeekRecapCard(day(30), 'user-2', storage.get)).not.toBeNull()
    expect(resolveWeekRecapCard(new Date(2027, 0, 4, 9), USER, storage.get)?.startKey).toBe('2026-12-28')
    expect(storage.values.size).toBe(1)
  })

  it('stockage indisponible : pas de carte, pas d’erreur', () => {
    const blocked = () => {
      throw new DOMException('refusé', 'SecurityError')
    }
    expect(resolveWeekRecapCard(day(28), USER, blocked)).toBeNull()
    const week = resolveWeekRecapCard(day(28), USER, memoryStorage().get)!
    expect(() => markWeekRecapSeen(week, USER, blocked)).not.toThrow()
  })
})
