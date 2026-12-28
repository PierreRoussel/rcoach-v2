/**
 * « Restaurer » un client archivé : le trigger coach_clients_restore_guard détache
 * l'athlète, qui doit accepter de nouveau. On vérifie le contrat du trigger, et que la
 * ligne ainsi obtenue n'ouvre plus le profil de l'athlète au coach.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { canSelect, canUpdate, type FixtureDb } from '@/lib/permissions/hasura-permission-eval'

const sql = readFileSync(
  join(process.cwd(), 'nhost/migrations/default/1766300100000_coach_client_restore_guard/up.sql'),
  'utf8',
)

const COACH = 'coach'
const ATHLETE = 'athlete'

function fixture(athleteId: string | null, status: string): FixtureDb {
  return {
    profiles: [{ id: COACH }, { id: ATHLETE }],
    friendships: [],
    coach_clients: [{ id: 'c1', coach_id: COACH, athlete_id: athleteId, status }],
  }
}

describe('restauration d’un client coach', () => {
  it('le trigger détache l’athlète, sans toucher aux appels admin', () => {
    expect(sql).toMatch(/BEFORE UPDATE ON public\.coach_clients/)
    expect(sql).toMatch(/NEW\.status = 'pending'\s+AND OLD\.status IS DISTINCT FROM 'pending'/)
    expect(sql).toMatch(/request_hasura_user_id\(\) IS NOT NULL/)
    expect(sql).toContain('NEW.athlete_id := NULL')
  })

  it('le coach peut restaurer, mais ne lit plus le profil avant la nouvelle acceptation', () => {
    const archived = fixture(ATHLETE, 'archived')
    expect(canUpdate(archived, 'coach_clients', archived.coach_clients![0]!, { status: 'pending' }, COACH)).toBe(true)
    const restored = fixture(null, 'pending')
    expect(canSelect(restored, 'profiles', { id: ATHLETE }, COACH)).toBe(false)
    const accepted = fixture(ATHLETE, 'active')
    expect(canSelect(accepted, 'profiles', { id: ATHLETE }, COACH)).toBe(true)
  })
})
