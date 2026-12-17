/**
 * Un utilisateur ne peut pas publier d'exercice dans le catalogue public (audit sécurité C2) :
 * ses exercices restent personnels, à la création comme à la modification.
 */
import { describe, expect, it } from 'vitest'

import { canInsert, canUpdate, type FixtureDb } from '@/lib/permissions/hasura-permission-eval'

const OWNER = 'owner'

const own = { id: 'e1', created_by: OWNER, is_public: false, name: 'Squat perso' }

function fixture(): FixtureDb {
  return { profiles: [{ id: OWNER }], exercises: [own] }
}

describe('exercises permissions', () => {
  it('création : exercice personnel accepté, exercice public refusé', () => {
    const db = { ...fixture(), exercises: [] }
    const input = { id: 'n', name: 'Fente', muscle_group: 'legs', is_public: false }
    expect(canInsert(db, 'exercises', input, OWNER)).toBe(true)
    expect(canInsert(db, 'exercises', { ...input, is_public: true }, OWNER)).toBe(false)
    expect(
      canInsert(db, 'exercises', { ...input, is_public: true, content_status: 'ready' }, OWNER),
    ).toBe(false)
  })

  it('modification : impossible de rendre public son exercice', () => {
    const db = fixture()
    expect(canUpdate(db, 'exercises', own, { name: 'Squat barre' }, OWNER)).toBe(true)
    expect(canUpdate(db, 'exercises', own, { is_public: true }, OWNER)).toBe(false)
    expect(canUpdate(db, 'exercises', own, { content_status: 'ready' }, OWNER)).toBe(false)
  })
})
