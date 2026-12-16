import { describe, expect, it } from 'vitest'

import { parseHeartRateSettingsForm } from '@/lib/workout/heart-rate-settings'

const now = new Date('2026-06-01T12:00:00Z')

describe('parseHeartRateSettingsForm', () => {
  it('accepte des champs vides (réinitialisation)', () => {
    expect(parseHeartRateSettingsForm({ birthYear: '', manualMaxHeartRate: ' ' }, now)).toEqual({
      ok: true,
      value: { birth_year: null, max_heart_rate_override: null },
    })
  })

  it('convertit des valeurs valides', () => {
    expect(
      parseHeartRateSettingsForm({ birthYear: '1990', manualMaxHeartRate: '195' }, now),
    ).toEqual({ ok: true, value: { birth_year: 1990, max_heart_rate_override: 195 } })
  })

  it('rejette une année improbable', () => {
    const result = parseHeartRateSettingsForm({ birthYear: '2020', manualMaxHeartRate: '' }, now)
    expect(result.ok).toBe(false)
  })

  it('rejette une FC max hors bornes ou décimale', () => {
    expect(parseHeartRateSettingsForm({ birthYear: '', manualMaxHeartRate: '90' }, now).ok).toBe(false)
    expect(parseHeartRateSettingsForm({ birthYear: '', manualMaxHeartRate: '185.5' }, now).ok).toBe(false)
  })
})
