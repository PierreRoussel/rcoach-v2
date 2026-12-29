import { describe, expect, it } from 'vitest'

import { activityHeartRate, canReadHeartRate, hardMinutes, summarizeHeartRate } from '@/lib/activity/heart-rate'

const samples = Array.from({ length: 12 }, (_, index) => ({ t: index * 10, bpm: index < 6 ? 120 : 170 }))
const recap = { avgBpm: 145.4, maxBpm: 170, sampleCount: 12, samples }

describe('cardio des autres sports', () => {
  it('résume les mesures, et se relit à l’identique', () => {
    const hr = summarizeHeartRate(recap, 180, 190)!
    expect(hr).toEqual({ avg: 145, max: 170, ref: 190, perMinute: [120, 170, 0] })
    expect(activityHeartRate({ details: { v: 2, hr } })).toEqual(hr)
    expect(hardMinutes(hr)).toBe(1)
  })
  it('trop peu de mesures : rien n’est enregistré, une lecture suivante pourra réussir', () => {
    expect(summarizeHeartRate({ ...recap, samples: samples.slice(0, 5) }, 180, 190)).toBeNull()
  })
  it('un détail absent ou abîmé ne montre rien', () => {
    expect(activityHeartRate({ details: { v: 1 } })).toBeNull()
    expect(activityHeartRate({ details: { v: 1, hr: { avg: 'x', max: 1, ref: 190, perMinute: [] } } })).toBeNull()
  })
  it('ne lit que les sept derniers jours', () => {
    const now = Date.parse('2026-12-29T12:00:00Z')
    expect(canReadHeartRate('2026-12-23T12:00:00Z', now)).toBe(true)
    expect(canReadHeartRate('2026-12-21T12:00:00Z', now)).toBe(false)
    expect(canReadHeartRate(null, now)).toBe(false)
  })
})
