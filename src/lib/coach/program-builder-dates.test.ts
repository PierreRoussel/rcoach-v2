import { describe, expect, it } from 'vitest'

import { isCustomWeeksOutOfRange, localTodayIso, resolveDurationWeeks } from './program-builder'

describe('localTodayIso', () => {
  it('donne le jour local, même juste après minuit', () => {
    expect(localTodayIso(new Date(2026, 11, 17, 0, 30))).toBe('2026-12-17')
    expect(localTodayIso(new Date(2026, 0, 1, 23, 59))).toBe('2026-01-01')
  })
})

describe('resolveDurationWeeks (personnalisée)', () => {
  it('ne propage jamais NaN quand le champ est vidé', () => {
    expect(resolveDurationWeeks('custom', Number.parseInt('', 10))).toBe(4)
  })

  it('borne entre 1 et 52 semaines', () => {
    expect(resolveDurationWeeks('custom', 0)).toBe(1)
    expect(resolveDurationWeeks('custom', 80)).toBe(52)
    expect(resolveDurationWeeks('3m')).toBe(12)
  })
})

describe('isCustomWeeksOutOfRange', () => {
  it('signale les saisies vides ou hors 1–52', () => {
    expect(isCustomWeeksOutOfRange('')).toBe(true)
    expect(isCustomWeeksOutOfRange('0')).toBe(true)
    expect(isCustomWeeksOutOfRange('53')).toBe(true)
    expect(isCustomWeeksOutOfRange('12')).toBe(false)
  })
})
