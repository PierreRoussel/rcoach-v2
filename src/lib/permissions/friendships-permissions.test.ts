/**
 * Permissions des amitiés lues depuis la metadata Hasura : une demande est toujours créée
 * en attente et seul son destinataire peut l'accepter ou la refuser (audit sécurité C1).
 */
import { describe, expect, it } from 'vitest'

import { canInsert, canUpdate, type FixtureDb } from '@/lib/permissions/hasura-permission-eval'

const ALICE = 'alice'
const BOB = 'bob'
const EVE = 'eve'

const pending = { id: 'f1', requester_id: ALICE, addressee_id: BOB, status: 'pending' }

function fixture(): FixtureDb {
  return {
    profiles: [ALICE, BOB, EVE].map((id) => ({ id })),
    friendships: [pending],
  }
}

describe('friendships permissions', () => {
  it('création : en attente uniquement, jamais directement acceptée', () => {
    const db = { ...fixture(), friendships: [] }
    expect(canInsert(db, 'friendships', { id: 'n', addressee_id: BOB, status: 'pending' }, EVE)).toBe(
      true,
    )
    expect(
      canInsert(db, 'friendships', { id: 'n', invited_email: 'x@y.fr', status: 'pending' }, EVE),
    ).toBe(true)
    expect(
      canInsert(db, 'friendships', { id: 'n', addressee_id: BOB, status: 'accepted' }, EVE),
    ).toBe(false)
    expect(
      canInsert(db, 'friendships', { id: 'n', addressee_id: EVE, requester_id: BOB, status: 'pending' }, EVE),
    ).toBe(false)
  })

  it('réponse : seul le destinataire accepte ou refuse', () => {
    const db = fixture()
    expect(canUpdate(db, 'friendships', pending, { status: 'accepted' }, BOB)).toBe(true)
    expect(canUpdate(db, 'friendships', pending, { status: 'declined' }, BOB)).toBe(true)
    expect(canUpdate(db, 'friendships', pending, { status: 'accepted' }, ALICE)).toBe(false)
    expect(canUpdate(db, 'friendships', pending, { status: 'accepted' }, EVE)).toBe(false)
  })

  it('le demandeur ne peut pas réorienter sa demande vers quelqu’un d’autre', () => {
    const db = fixture()
    expect(canUpdate(db, 'friendships', pending, { addressee_id: EVE }, ALICE)).toBe(false)
    expect(canUpdate(db, 'friendships', pending, { addressee_id: EVE }, BOB)).toBe(false)
  })

  it('une demande déjà traitée ne repasse pas à acceptée', () => {
    const declined = { ...pending, status: 'declined' }
    const db = { ...fixture(), friendships: [declined] }
    expect(canUpdate(db, 'friendships', declined, { status: 'accepted' }, BOB)).toBe(false)
  })
})
