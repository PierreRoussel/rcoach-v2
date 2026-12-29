import { describe, expect, it } from 'vitest'

import { adjustedSpan } from '@/lib/group-class/adjust-times'
import { compareWithLastVisit, curveOf, deltaLabel, feelingNote } from '@/lib/group-class/compare'
import { buildMyBooking } from '@/lib/group-class/fixtures'
import { measuredPerMinute } from '@/lib/group-class/heart-rate-sync'
import { classReminders } from '@/lib/group-class/reminders'
import type { PreviousVisit } from '@/lib/group-class/types'
import { groupClassPathFromUrl } from '@/lib/group-class/urls'

const PARIS = 'Europe/Paris'

function visit(day: string, overrides: Partial<PreviousVisit> = {}): PreviousVisit {
  return {
    workout_id: day,
    started_at: `${day}T18:00:00Z`,
    avg_bpm: 154,
    max_bpm: 181,
    per_minute: Array.from({ length: 60 }, () => 154),
    reference_max_bpm: 200,
    perceived_effort: 7,
    ...overrides,
  }
}

const heart = {
  avgBpm: 148,
  maxBpm: 176,
  perMinute: Array.from({ length: 60 }, () => 148),
  maxHeartRate: 190,
}
const base = { startedAt: '2027-01-12T18:00:00Z', timeZone: PARIS }

describe('comparaison avec la dernière venue', () => {
  it('décrit l’écart et sa date', () => {
    const result = compareWithLastVisit({ ...base, heart, previous: [visit('2027-01-05')] })
    expect(result.avgDelta).toBe(-6)
    expect(result.maxDelta).toBe(-5)
    expect(deltaLabel(result.avgDelta!, result.referenceLabel)).toBe('6 de moins que le 5\u00a0janvier')
    expect(result.trend).toBeNull()
  })

  it('recalcule les zones de la référence avec la FC max d’aujourd’hui', () => {
    const result = compareWithLastVisit({ ...base, heart, previous: [visit('2027-01-05')] })
    // 154 bpm : zone 4 sur 190, alors que la séance avait été classée sur 200 (zone 3).
    expect(result.referenceZones).toEqual([0, 0, 0, 60, 0])
    expect(result.effortDelta).toBeLessThan(0)
  })

  it('prend la venue précédente qui a du cardio', () => {
    const result = compareWithLastVisit({
      ...base,
      heart,
      previous: [visit('2026-12-29', { avg_bpm: 150 }), visit('2027-01-05', { avg_bpm: null, per_minute: null })],
    })
    expect(result.referenceLabel).toBe('29\u00a0décembre')
    expect(result.avgDelta).toBe(-2)
  })

  it('ne compare rien sans cardio cette fois', () => {
    const result = compareWithLastVisit({ ...base, heart: null, previous: [visit('2027-01-05')] })
    expect(result).toMatchObject({ reference: null, avgDelta: null, curve: null, trend: null })
  })

  it('masque une courbe mesurée sur moins de 70 % des minutes', () => {
    expect(curveOf([...Array(6).fill(140), ...Array(4).fill(0)])).toBeNull()
    expect(curveOf([...Array(7).fill(140), ...Array(3).fill(0)])).toHaveLength(10)
  })

  it('montre la tendance dès 3 venues, 8 au plus, dans l’ordre du temps', () => {
    const previous = Array.from({ length: 8 }, (_, index) => visit(`2026-12-${20 - index}`))
    const { trend } = compareWithLastVisit({ ...base, heart, previous })
    expect(trend).toHaveLength(8)
    expect(trend!.at(-1)).toEqual({ startedAt: base.startedAt, avgBpm: 148 })
    expect(trend![0].startedAt < trend![1].startedAt).toBe(true)
  })

  it('ne parle de cœur plus bas que si le ressenti est proche', () => {
    const input = { avgDelta: -6, previous: visit('2027-01-05'), timeZone: PARIS }
    expect(feelingNote({ ...input, effort: 7 })).toMatch(/^Même ressenti, cœur plus bas/)
    expect(feelingNote({ ...input, effort: 3 })).toBe('Ressenti 3 cette fois, 7 le 5\u00a0janvier.')
    expect(feelingNote({ ...input, effort: 7, avgDelta: null })).toBe('Ressenti 7 cette fois, 7 le 5\u00a0janvier.')
  })
})

describe('lecture de la montre', () => {
  it('laisse à 0 les minutes sans mesure et ignore ce qui déborde du cours', () => {
    const samples = [
      { t: 5, bpm: 100 },
      { t: 50, bpm: 110 },
      { t: 130, bpm: 140 },
      { t: 400, bpm: 90 },
    ]
    expect(measuredPerMinute(samples, 180)).toEqual([105, 0, 140])
  })
})

describe('horaires réels', () => {
  const workout = { started_at: '2027-01-12T18:00:00Z', ended_at: '2027-01-12T19:00:00Z' }
  const now = new Date('2027-01-12T21:00:00Z')

  it('décale à l’heure du lieu', () => {
    expect(adjustedSpan(workout, '19:05', '20:20', PARIS, now)).toEqual({
      started_at: '2027-01-12T18:05:00.000Z',
      ended_at: '2027-01-12T19:20:00.000Z',
    })
  })

  it('passe minuit par le plus court chemin', () => {
    const late = { started_at: '2027-01-12T21:00:00Z', ended_at: '2027-01-12T22:45:00Z' }
    expect(adjustedSpan(late, '22:00', '00:10', PARIS, new Date('2027-01-13T08:00:00Z'))).toMatchObject({
      ended_at: '2027-01-12T23:10:00.000Z',
    })
  })

  it('refuse une fin avant le début, ou dans le futur', () => {
    expect(adjustedSpan(workout, '20:00', '19:30', PARIS, now)).toHaveProperty('error')
    expect(adjustedSpan(workout, '19:00', '23:00', PARIS, now)).toHaveProperty('error')
    expect(adjustedSpan(workout, '', '20:00', PARIS, now)).toHaveProperty('error')
  })
})

describe('rappels du téléphone', () => {
  const now = Date.parse('2027-01-11T12:00:00Z')

  it('prévient 2 h avant un cours confirmé, avec un identifiant réservé aux cours', () => {
    const [reminder, ...rest] = classReminders(
      [buildMyBooking(), buildMyBooking({ id: 'attente', my_status: 'waitlisted' })],
      true,
      now,
    )
    expect(rest).toHaveLength(0)
    expect(reminder.at.toISOString()).toBe('2027-01-12T16:00:00.000Z')
    expect(reminder.body).toMatch(/Vérifie qu’il est maintenu/)
    expect(reminder.id).toBeLessThan(10_000)
  })

  it('se tait si les rappels sont coupés ou le cours annulé', () => {
    expect(classReminders([buildMyBooking()], false, now)).toEqual([])
    expect(classReminders([buildMyBooking({ status: 'cancelled' })], true, now)).toEqual([])
  })
})

describe('lien ouvert depuis Android', () => {
  it('n’accepte que les pages de cours de rcoach.fr', () => {
    expect(groupClassPathFromUrl('https://rcoach.fr/cours/abc?seance=1')).toBe('/cours/abc?seance=1')
    expect(groupClassPathFromUrl('https://exemple.fr/cours/abc')).toBeNull()
    expect(groupClassPathFromUrl('https://rcoach.fr/app/profile')).toBeNull()
  })
})
