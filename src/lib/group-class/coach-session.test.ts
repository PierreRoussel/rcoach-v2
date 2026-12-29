import { describe, expect, it } from 'vitest'

import { classStats, sessionOutcome } from '@/lib/group-class/class-stats'
import { buildMyBooking } from '@/lib/group-class/fixtures'
import { buildIcs } from '@/lib/group-class/ics'
import { groupClassOccurrences } from '@/lib/group-class/occurrences'
import { canApplyToSeries, notifiesPeople, sessionChanges, sessionEditValues } from '@/lib/group-class/session-edit'
import type { CoachSessionDetail } from '@/lib/group-class/types'

const session: CoachSessionDetail = {
  id: 'seance',
  class_id: 'cours',
  series_id: 'serie',
  title: 'Cardio chorégraphié',
  starts_at: '2027-01-12T18:00:00Z',
  ends_at: '2027-01-12T19:00:00Z',
  time_zone: 'Europe/Paris',
  capacity: 20,
  confirmed: 10,
  waitlisted: 0,
  venue: 'Studio Rivage',
  venue_address: '',
  status: 'scheduled',
  cancel_reason: null,
  online_url: null,
  present: 0,
  present_qr: 0,
  absent: 0,
  late_cancels: 0,
  share_token: 'jeton',
  payment_tracked: false,
  payment_required: false,
  archived: false,
  check_in_token: 'qr',
  following: { count: 4, last_starts_at: null },
  attendees: [],
}
const before = Date.parse('2027-01-10T12:00:00Z')
const after = Date.parse('2027-01-12T20:00:00Z')

describe('modifier une séance', () => {
  it('n’envoie que ce qui a changé, et annonce qui sera prévenu', () => {
    const values = sessionEditValues(session)
    expect(sessionChanges(session, values)).toEqual({})
    const later = sessionChanges(session, { ...values, time: '19:30' })
    expect(later).toEqual({ local_time: '19:30' })
    expect(notifiesPeople(later)).toBe(true)
    expect(notifiesPeople(sessionChanges(session, { ...values, capacity: 25 }))).toBe(false)
  })

  it('une nouvelle date ne concerne qu’une séance', () => {
    expect(canApplyToSeries({ local_time: '19:30' }, 4)).toBe(true)
    expect(canApplyToSeries({ local_time: '19:30' }, 1)).toBe(false)
    expect(canApplyToSeries({ date: '2027-01-13' }, 4)).toBe(false)
  })
})

describe('chiffres du cours', () => {
  it('sans appel, personne n’est compté absent', () => {
    expect(classStats([session], after)).toMatchObject({ past: 1, fill: 50, present: 0, absent: 0 })
    expect(sessionOutcome(session, after)).toBe('Appel à faire')
  })

  it('une séance à venir ne compte pas encore', () => {
    expect(classStats([session], before)).toMatchObject({ past: 0, fill: null })
    expect(sessionOutcome(session, before)).toBe('À venir')
  })
})

describe('planning du participant', () => {
  it('affiche la réservation au jour et à l’heure de l’appareil', () => {
    expect(groupClassOccurrences([buildMyBooking()], before, 'Europe/Paris')).toMatchObject([
      { date: '2027-01-12', timeLocal: '19:00:00', groupClass: { status: 'confirmed' } },
    ])
  })

  it('jamais de « Manqué » : rien une fois le cours fini ou annulé', () => {
    expect(groupClassOccurrences([buildMyBooking()], after, 'Europe/Paris')).toEqual([])
    expect(groupClassOccurrences([buildMyBooking({ status: 'cancelled' })], before, 'Europe/Paris')).toEqual([])
  })
})

describe('fichier agenda', () => {
  it('échappe le texte, plie les lignes et garde le même identifiant', () => {
    const ics = buildIcs([
      {
        sessionId: 'seance',
        title: 'Cardio, niveau « tous »',
        startsAt: session.starts_at,
        endsAt: session.ends_at,
        location: 'Studio Rivage, 8 rue des Tanneurs, Lyon',
        description: `Avec Léa\n${'é'.repeat(80)}`,
        url: 'https://rcoach.fr/app/cours/seance',
      },
    ])
    expect(ics).toContain('UID:seance@rcoach.fr')
    expect(ics).toContain('DTSTART:20270112T180000Z')
    expect(ics).toContain('SUMMARY:Cardio\\, niveau')
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })
})
