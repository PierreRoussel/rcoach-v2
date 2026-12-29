import { describe, expect, it } from 'vitest'

import { canEnterLive } from '@/lib/group-class/booking'
import { constraintsFor, encodingsFor, tileQuality } from '@/lib/group-class/live/media'
import { liveMinutes } from '@/lib/group-class/live/summary'
import { classReminders } from '@/lib/group-class/reminders'
import type { MyBooking } from '@/lib/group-class/types'

const START = Date.parse('2027-01-12T18:00:00Z')
const MINUTE = 60_000
const booking = (extra: Partial<MyBooking> = {}) =>
  ({
    id: 's1', title: 'Cardio', status: 'scheduled', my_status: 'confirmed', live: true, time_zone: 'Europe/Paris',
    starts_at: new Date(START).toISOString(), ends_at: new Date(START + 45 * MINUTE).toISOString(), ...extra,
  }) as MyBooking

describe('accès au live', () => {
  it('ouvre 15 min avant et ferme quand le coach termine', () => {
    expect(canEnterLive(booking(), START - 16 * MINUTE)).toBe(false)
    expect(canEnterLive(booking(), START - 15 * MINUTE)).toBe(true)
    expect(canEnterLive(booking({ live_on: true }), START - 20 * MINUTE)).toBe(true)
    expect(canEnterLive(booking({ live_ended: true }), START + MINUTE)).toBe(false)
    expect(canEnterLive(booking({ live: false }), START)).toBe(false)
    // Base pas encore à jour : le champ manque.
    expect(canEnterLive(booking({ live: undefined }), START)).toBe(false)
  })
})

describe('rappels du téléphone', () => {
  const times = (list: ReturnType<typeof classReminders>) => list.map(({ at }) => (START - at.getTime()) / MINUTE)

  it('ajoute un rappel 10 min avant un live, avec des numéros distincts', () => {
    const reminders = classReminders([booking(), booking({ id: 's2', live: false })], true, START - 180 * MINUTE)
    expect(times(reminders)).toEqual([120, 120, 10])
    expect(new Set(reminders.map(({ id }) => id)).size).toBe(3)
    expect(reminders[2].body).toContain('Live prévu')
  })

  it('ne programme rien dans le passé', () => {
    expect(times(classReminders([booking()], true, START - 60 * MINUTE))).toEqual([10])
    expect(classReminders([booking()], true, START - 5 * MINUTE)).toEqual([])
    expect(classReminders([booking()], false, START - 180 * MINUTE)).toEqual([])
  })
})

describe('durée du live', () => {
  const session = booking() as never
  const iso = (minutes: number) => new Date(START + minutes * MINUTE).toISOString()
  it('reste dans les horaires prévus', () => {
    expect(liveMinutes({ session, started_at: iso(-10), ended_at: iso(60) })).toBe(45)
    expect(liveMinutes({ session, started_at: iso(5), ended_at: iso(30) })).toBe(25)
    expect(liveMinutes({ session, started_at: null, ended_at: null })).toBe(0)
  })
})

describe('image et son envoyés', () => {
  it('le coach émet mieux qu’un participant', () => {
    const total = (coach: boolean) => encodingsFor('camera', coach).reduce((sum, item) => sum + (item.maxBitrate ?? 0), 0)
    expect(total(true)).toBeGreaterThan(total(false))
    expect([tileQuality(6), tileQuality(7)]).toEqual(['h', 'l'])
  })

  it('le mode musique coupe les traitements de voix', () => {
    expect(constraintsFor('mic', { coach: true, music: true }).audio).toMatchObject({
      echoCancellation: false, noiseSuppression: false, autoGainControl: false,
    })
    expect(constraintsFor('mic', { coach: true }).audio).toMatchObject({ echoCancellation: true })
  })
})
