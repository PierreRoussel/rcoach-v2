import { describe, expect, it } from 'vitest'

import { notifiesPeople, sessionChanges, sessionEditValues, validateSessionEdit } from '@/lib/group-class/session-edit'
import type { CoachSessionDetail } from '@/lib/group-class/types'

const session = (extra: Partial<CoachSessionDetail> = {}) =>
  ({
    starts_at: '2027-01-12T18:00:00Z', ends_at: '2027-01-12T19:00:00Z', time_zone: 'Europe/Paris',
    venue: '', venue_address: '', capacity: 20, live: true, online_url: 'https://rcoach.fr/live/s1', ...extra,
  }) as CoachSessionDetail

describe('modifier la séance d’un live', () => {
  it('ne montre ni ne renvoie l’adresse du live', () => {
    const values = sessionEditValues(session())
    expect(values).toMatchObject({ live: true, onlineUrl: '' })
    expect(validateSessionEdit(values, true)).toEqual({})
    expect(sessionChanges(session(), { ...values, capacity: 30 })).toEqual({ capacity: 30 })
    expect(validateSessionEdit({ ...values, capacity: 60 }, true).capacity).toBeTruthy()
  })

  it('passe du live au lien du coach, et l’inverse, sans email', () => {
    const own = { ...sessionEditValues(session()), live: false }
    expect(validateSessionEdit(own, true).onlineUrl).toBeTruthy()
    const changes = sessionChanges(session(), { ...own, onlineUrl: 'https://zoom.example/1' })
    expect(changes).toEqual({ live: false, online_url: 'https://zoom.example/1' })
    expect(notifiesPeople(changes)).toBe(false)
    const url = session({ live: false, online_url: 'https://zoom.example/1' })
    expect(sessionChanges(url, { ...sessionEditValues(url), live: true })).toEqual({ live: true })
  })
})
