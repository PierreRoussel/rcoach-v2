/**
 * Permissions des messages coach lues depuis la metadata Hasura : visibles du coach
 * et de ses athlètes actifs uniquement, publiables par un compte coach seulement.
 */
import { describe, expect, it } from 'vitest'

import {
  canInsert,
  canSelect,
  getPermission,
  type FixtureDb,
} from '@/lib/permissions/hasura-permission-eval'

const COACH = 'coach'
const ATHLETE = 'athlete-active'
const FORMER = 'athlete-archived'
const STRANGER = 'stranger'

const post = { id: 'cp1', coach_id: COACH, body: 'Bravo à tous' }

function fixture(): FixtureDb {
  return {
    profiles: [
      { id: COACH, role: 'coach' },
      { id: ATHLETE, role: 'athlete' },
      { id: FORMER, role: 'athlete' },
      { id: STRANGER, role: 'athlete' },
    ],
    coach_clients: [
      { id: 'cc1', coach_id: COACH, athlete_id: ATHLETE, status: 'active' },
      { id: 'cc2', coach_id: COACH, athlete_id: FORMER, status: 'archived' },
    ],
    coach_posts: [post],
  }
}

describe('coach_posts permissions', () => {
  it('lecture : le coach et ses athlètes actifs uniquement', () => {
    const db = fixture()
    expect(canSelect(db, 'coach_posts', post, COACH)).toBe(true)
    expect(canSelect(db, 'coach_posts', post, ATHLETE)).toBe(true)
    expect(canSelect(db, 'coach_posts', post, FORMER)).toBe(false)
    expect(canSelect(db, 'coach_posts', post, STRANGER)).toBe(false)
  })

  it('publication : réservée aux comptes coach, jamais au nom d’un autre', () => {
    const db = { ...fixture(), coach_posts: [] }
    const input = { id: 'new', body: 'Go' }
    expect(canInsert(db, 'coach_posts', input, COACH)).toBe(true)
    expect(canInsert(db, 'coach_posts', input, ATHLETE)).toBe(false)
    expect(canInsert(db, 'coach_posts', { ...input, coach_id: COACH }, ATHLETE)).toBe(false)
  })

  it('pas de modification ; suppression réservée à l’auteur', () => {
    expect(getPermission('coach_posts', 'update')).toBeNull()
    expect(getPermission('coach_posts', 'delete')?.filter).toEqual({
      coach_id: { _eq: 'X-Hasura-User-Id' },
    })
  })
})
