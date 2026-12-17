/**
 * Plus d'annuaire global des profils (audit sécurité H1) : un compte ne lit que son
 * profil, ceux de ses amis et demandes d'ami, et ceux de ses relations coach.
 */
import { describe, expect, it } from 'vitest'

import { canSelect, type FixtureDb } from '@/lib/permissions/hasura-permission-eval'

const ME = 'me'
const FRIEND = 'friend'
const REQUESTER = 'requester'
const COACH = 'coach'
const ATHLETE = 'athlete'
const STRANGER = 'stranger'

function fixture(): FixtureDb {
  return {
    profiles: [ME, FRIEND, REQUESTER, COACH, ATHLETE, STRANGER].map((id) => ({
      id,
      friend_code: `RCOACH-${id.toUpperCase().slice(0, 6)}`,
    })),
    friendships: [
      { id: 'f1', requester_id: ME, addressee_id: FRIEND, status: 'accepted' },
      { id: 'f2', requester_id: REQUESTER, addressee_id: ME, status: 'pending' },
    ],
    coach_clients: [
      { id: 'c1', coach_id: COACH, athlete_id: ME, status: 'active' },
      { id: 'c2', coach_id: ME, athlete_id: ATHLETE, status: 'archived' },
    ],
  }
}

function profile(db: FixtureDb, id: string) {
  return db.profiles!.find((row) => row.id === id)!
}

describe('profiles permissions', () => {
  it('un inconnu n’est pas listable malgré son code ami', () => {
    const db = fixture()
    expect(canSelect(db, 'profiles', profile(db, STRANGER), ME)).toBe(false)
  })

  it('soi-même, amis et demandes d’ami restent visibles', () => {
    const db = fixture()
    expect(canSelect(db, 'profiles', profile(db, ME), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, FRIEND), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, REQUESTER), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, ME), REQUESTER)).toBe(true)
  })

  it('relations coach : coach actif côté athlète, tous ses athlètes côté coach', () => {
    const db = fixture()
    expect(canSelect(db, 'profiles', profile(db, COACH), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, ATHLETE), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, ME), ATHLETE)).toBe(false)
  })
})
