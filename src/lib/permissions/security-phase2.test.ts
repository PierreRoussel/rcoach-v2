/**
 * Phase 2 du déploiement sécurité (docs/deploiement-securite-2026-12.md) : les droits
 * gardés pour les APK antérieures à la 1.3.0 (R1, R2, R3) sont retirés. Ce test fige
 * l'état strict, et ce que le rôle public doit continuer à lire (modèles partagés,
 * catalogue).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  canSelect,
  evaluateBoolExp,
  getPermission,
  type FixtureDb,
  type Row,
} from '@/lib/permissions/hasura-permission-eval'

const TABLES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../nhost/metadata/databases/default/tables',
)

function canPublicSelect(db: FixtureDb, table: string, row: Row) {
  const permission = getPermission(table, 'select', 'public')
  return permission ? evaluateBoolExp(db, table, row, permission.filter, '') : false
}

describe('phase 2 : droits de compatibilité retirés', () => {
  it('aucun droit marqué « Compat APK » ne reste dans la metadata', () => {
    const leftovers = fs
      .readdirSync(TABLES_DIR)
      .filter((file) => fs.readFileSync(path.join(TABLES_DIR, file), 'utf8').includes('Compat APK'))
    expect(leftovers).toEqual([])
  })

  it.each(['workouts', 'workout_exercises', 'sets', 'workout_heart_rate', 'feed_posts'])(
    'R3 : %s n’est pas lisible sans compte, partagé ou non',
    (table) => {
      expect(getPermission(table, 'select', 'public')).toBeNull()
    },
  )

  it('R1 : photos du fil illisibles sans compte, même rattachées à une publication', () => {
    const file = (bucket_id: string) => ({ id: `f-${bucket_id}`, bucket_id })
    const db: FixtureDb = {
      files: [file('feed-photos'), file('avatars')],
      feed_posts: [{ id: 'fp1', photo_file_id: 'f-feed-photos' }],
    }
    expect(canPublicSelect(db, 'files', file('feed-photos'))).toBe(false)
    expect(canPublicSelect(db, 'files', file('avatars'))).toBe(true)
    expect(canPublicSelect(db, 'files', file('catalog-media'))).toBe(true)
    expect(canPublicSelect(db, 'files', file('exercise-illustrations'))).toBe(true)
  })

  it('R2 : un compte inconnu avec code ami n’est pas lisible', () => {
    const stranger = { id: 'stranger', friend_code: 'RCOACH-STRANG' }
    const db: FixtureDb = {
      profiles: [{ id: 'me', friend_code: 'RCOACH-MEMEME' }, stranger],
      friendships: [],
      coach_clients: [],
    }
    expect(canSelect(db, 'profiles', stranger, 'me')).toBe(false)
  })
})

describe('phase 2 : lectures publiques conservées', () => {
  const db: FixtureDb = {
    profiles: [{ id: 'sharer' }, { id: 'workout-sharer' }],
    workouts: [{ id: 'w1', user_id: 'workout-sharer', share_token: 'jeton' }],
    workout_exercises: [{ id: 'we1', workout_id: 'w1', exercise_id: 'e-workout' }],
    workout_templates: [
      { id: 't-shared', user_id: 'sharer', share_token: 'jeton' },
      { id: 't-private', user_id: 'sharer', share_token: null },
      { id: 't-catalog', user_id: null, share_token: null },
      { id: 't-premium', user_id: null, share_token: null },
    ],
    catalog_session_templates: [
      { id: 'c1', source_workout_template_id: 't-catalog', is_published: true, is_premium: false },
      { id: 'c2', source_workout_template_id: 't-premium', is_published: true, is_premium: true },
    ],
    workout_template_exercises: [
      { id: 'l1', template_id: 't-shared', exercise_id: 'e-custom' },
      { id: 'l2', template_id: 't-private', exercise_id: 'e-private' },
      { id: 'l3', template_id: 't-catalog', exercise_id: 'e-catalog' },
      { id: 'l4', template_id: 't-premium', exercise_id: 'e-premium' },
    ],
  }
  const template = (id: string) => db.workout_templates!.find((row) => row.id === id)!
  const line = (id: string) => db.workout_template_exercises!.find((row) => row.id === id)!

  it('modèle partagé : modèle, lignes, exercice perso et auteur', () => {
    expect(canPublicSelect(db, 'workout_templates', template('t-shared'))).toBe(true)
    expect(canPublicSelect(db, 'workout_template_exercises', line('l1'))).toBe(true)
    expect(canPublicSelect(db, 'exercises', { id: 'e-custom', is_public: false })).toBe(true)
    expect(canPublicSelect(db, 'profiles', { id: 'sharer' })).toBe(true)
  })

  it('modèle non partagé : rien', () => {
    expect(canPublicSelect(db, 'workout_templates', template('t-private'))).toBe(false)
    expect(canPublicSelect(db, 'workout_template_exercises', line('l2'))).toBe(false)
    expect(canPublicSelect(db, 'exercises', { id: 'e-private', is_public: false })).toBe(false)
  })

  it('séance partagée : ni son auteur ni ses exercices ne sont lisibles directement', () => {
    expect(canPublicSelect(db, 'profiles', { id: 'workout-sharer' })).toBe(false)
    expect(canPublicSelect(db, 'exercises', { id: 'e-workout', is_public: false })).toBe(false)
  })

  it('pages /modeles-seance : exercices des séances gratuites publiées seulement', () => {
    expect(canPublicSelect(db, 'exercises', { id: 'e-catalog', is_public: true })).toBe(true)
    expect(canPublicSelect(db, 'exercises', { id: 'e-catalog', is_public: false })).toBe(false)
    expect(canPublicSelect(db, 'exercises', { id: 'e-premium', is_public: true })).toBe(false)
  })
})
