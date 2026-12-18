/**
 * Phase 1 du déploiement sécurité (docs/deploiement-securite-2026-12.md) : droits gardés
 * pour l'APK déjà installé, qui embarque l'ancien front. Ces droits sont retirés en
 * phase 2 (branche nightly/security-phase2), qui supprime aussi ce fichier.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

import { canSelect, getPermission, type FixtureDb } from '@/lib/permissions/hasura-permission-eval'

const TABLES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../nhost/metadata/databases/default/tables',
)

const COMPAT_MARKER = 'Compat APK <= version actuelle, retirer en phase 2'

function readTable(file: string) {
  return fs.readFileSync(path.join(TABLES_DIR, file), 'utf8')
}

describe('compat APK : séance partagée lue directement par jeton (R3)', () => {
  it('expose au rôle public seulement les colonnes de l’ancienne requête', () => {
    expect(getPermission('workouts', 'select', 'public')?.columns).toEqual([
      'id',
      'title',
      'started_at',
      'ended_at',
      'notes',
      'share_token',
    ])
    expect(getPermission('workout_exercises', 'select', 'public')?.columns).toEqual([
      'id',
      'sort_order',
      'equipment',
      'tracking_mode',
    ])
    const setColumns = getPermission('sets', 'select', 'public')?.columns
    expect(setColumns).not.toContain('completed_at')
    expect(setColumns).toContain('weight_kg')
  })

  it('ne rouvre pas la fréquence cardiaque en anonyme', () => {
    expect(getPermission('workout_heart_rate', 'select', 'public')).toBeNull()
  })

  it('limite la lecture anonyme aux séances dont le partage est actif', () => {
    const filter = getPermission('workouts', 'select', 'public')?.filter
    expect(filter).toEqual({ share_token: { _is_null: false } })
  })

  it.each([
    'public_workouts.yaml',
    'public_workout_exercises.yaml',
    'public_sets.yaml',
    'public_exercises.yaml',
    'public_profiles.yaml',
    'storage_files.yaml',
  ])('%s signale ses droits de compatibilité à retirer', (file) => {
    expect(readTable(file)).toContain(COMPAT_MARKER)
  })
})

describe('compat APK : photos du fil en URL anonyme (R1)', () => {
  it('limite le rôle public aux photos rattachées à une publication', () => {
    const meta = parse(readTable('storage_files.yaml')) as {
      select_permissions: Array<{ role: string; permission: { filter: unknown } }>
    }
    const publicFilter = meta.select_permissions.find((entry) => entry.role === 'public')
      ?.permission.filter
    expect(publicFilter).toEqual({
      _or: [
        { bucket_id: { _in: ['avatars', 'catalog-media', 'exercise-illustrations'] } },
        {
          _and: [
            { bucket_id: { _eq: 'feed-photos' } },
            { feed_posts: { id: { _is_null: false } } },
          ],
        },
      ],
    })
  })
})

describe('compat APK : recherche d’ami par code (R2)', () => {
  it('un compte avec code ami reste trouvable par l’ancien front', () => {
    const db: FixtureDb = {
      profiles: [
        { id: 'me', friend_code: 'RCOACH-MEMEME' },
        { id: 'stranger', friend_code: 'RCOACH-STRANG' },
      ],
      friendships: [],
      coach_clients: [],
    }
    expect(canSelect(db, 'profiles', db.profiles![1]!, 'me')).toBe(true)
  })
})
