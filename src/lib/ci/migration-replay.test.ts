import { describe, expect, it } from 'vitest'

import { missingReferences, versionOf } from '../../../scripts/lib/migration-replay.mjs'

const schema = {
  columns: ['public.programs.id', 'public.programs.coach_id', 'public.program_days.program_id'],
  functions: ['public.start_trial'],
}
const programs = {
  table: { name: 'programs', schema: 'public' },
  object_relationships: [{ name: 'coach', using: { foreign_key_constraint_on: 'coach_id' } }],
  array_relationships: [
    {
      name: 'program_days',
      using: { foreign_key_constraint_on: { column: 'program_id', table: { name: 'program_days', schema: 'public' } } },
    },
  ],
  select_permissions: [{ role: 'user', permission: { columns: ['id', 'coach_id'], filter: {} } }],
  insert_permissions: [{ role: 'user', permission: { check: {}, set: { coach_id: 'x-hasura-User-Id' } } }],
}

describe('metadata Hasura face au schéma rejoué', () => {
  it('ne signale rien quand tout existe', () => {
    const metadata = {
      tables: [programs, { table: { name: 'users', schema: 'auth' } }],
      functions: [{ function: { name: 'start_trial', schema: 'public' } }],
    }
    expect(missingReferences(metadata, schema)).toEqual([])
  })

  it('signale table, colonne de permission, relation et fonction absentes', () => {
    const metadata = {
      tables: [
        { table: { name: 'fantome', schema: 'public' } },
        {
          ...programs,
          object_relationships: [{ name: 'athlete', using: { foreign_key_constraint_on: 'athlete_id' } }],
          select_permissions: [{ role: 'user', permission: { columns: ['id', 'prix'], filter: {} } }],
        },
      ],
      functions: [{ function: { name: 'disparue', schema: 'public' } }],
    }
    expect(missingReferences(metadata, schema)).toEqual([
      'table public.fantome',
      'public.programs.prix (select_permissions, rôle user)',
      'public.programs.athlete_id (relation athlete)',
      'fonction public.disparue',
    ])
  })

  it('trie par version numérique', () => {
    expect(['1765940000000_b', '1744870000000_a'].sort((a, b) => versionOf(a) - versionOf(b))[0]).toBe('1744870000000_a')
  })
})
