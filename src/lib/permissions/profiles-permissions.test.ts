/**
 * Plus d'annuaire global des profils (audit sécurité H1) : un compte ne lit que son
 * profil, ceux de ses amis et demandes d'ami reçues, et ceux de ses relations coach.
 *
 * Les profils de la fixture n'ont pas de code ami : la branche de compatibilité
 * « friend_code non nul » de la phase 1 (security-compat-phase1.test.ts) ne masque
 * donc pas les règles testées ici.
 */
import { describe, expect, it } from 'vitest'

import { canSelect, type FixtureDb } from '@/lib/permissions/hasura-permission-eval'

const ME = 'me'
const FRIEND = 'friend'
const REQUESTER = 'requester'
const DECLINED_REQUESTER = 'declined-requester'
const PENDING_TARGET = 'pending-target'
const COACH = 'coach'
const ATHLETE = 'athlete'
const PENDING_ATHLETE = 'pending-athlete'
const FORMER_ATHLETE = 'former-athlete'
const STRANGER = 'stranger'

function fixture(): FixtureDb {
  return {
    profiles: [
      ME,
      FRIEND,
      REQUESTER,
      DECLINED_REQUESTER,
      PENDING_TARGET,
      COACH,
      ATHLETE,
      PENDING_ATHLETE,
      FORMER_ATHLETE,
      STRANGER,
    ].map((id) => ({ id, friend_code: null })),
    friendships: [
      { id: 'f1', requester_id: ME, addressee_id: FRIEND, status: 'accepted' },
      { id: 'f2', requester_id: REQUESTER, addressee_id: ME, status: 'pending' },
      { id: 'f3', requester_id: DECLINED_REQUESTER, addressee_id: ME, status: 'declined' },
      { id: 'f4', requester_id: ME, addressee_id: PENDING_TARGET, status: 'pending' },
    ],
    coach_clients: [
      { id: 'c1', coach_id: COACH, athlete_id: ME, status: 'active' },
      { id: 'c2', coach_id: ME, athlete_id: ATHLETE, status: 'active' },
      { id: 'c3', coach_id: ME, athlete_id: PENDING_ATHLETE, status: 'pending' },
      { id: 'c4', coach_id: ME, athlete_id: FORMER_ATHLETE, status: 'archived' },
    ],
  }
}

function profile(db: FixtureDb, id: string) {
  return db.profiles!.find((row) => row.id === id)!
}

describe('profiles permissions', () => {
  it('un inconnu n’est pas lisible', () => {
    const db = fixture()
    expect(canSelect(db, 'profiles', profile(db, STRANGER), ME)).toBe(false)
  })

  it('soi-même, amis acceptés et auteurs de demandes reçues restent visibles', () => {
    const db = fixture()
    expect(canSelect(db, 'profiles', profile(db, ME), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, FRIEND), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, ME), FRIEND)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, REQUESTER), ME)).toBe(true)
  })

  it('une demande en attente n’ouvre pas le profil du destinataire (S1)', () => {
    const db = fixture()
    expect(canSelect(db, 'profiles', profile(db, PENDING_TARGET), ME)).toBe(false)
    // Le destinataire voit le demandeur pour pouvoir répondre.
    expect(canSelect(db, 'profiles', profile(db, ME), PENDING_TARGET)).toBe(true)
  })

  it('une demande refusée ne laisse plus voir son auteur', () => {
    const db = fixture()
    expect(canSelect(db, 'profiles', profile(db, DECLINED_REQUESTER), ME)).toBe(false)
  })

  it('relations coach : actives et en attente seulement', () => {
    const db = fixture()
    expect(canSelect(db, 'profiles', profile(db, COACH), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, ATHLETE), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, PENDING_ATHLETE), ME)).toBe(true)
    expect(canSelect(db, 'profiles', profile(db, FORMER_ATHLETE), ME)).toBe(false)
    // L'ancien athlète ne voit plus non plus son ancien coach.
    expect(canSelect(db, 'profiles', profile(db, ME), FORMER_ATHLETE)).toBe(false)
  })
})
