/**
 * Matrice de permissions coach ↔ athlète lue depuis la metadata Hasura (audit P0-05).
 * Acteurs : coach actif, coach dont la relation est archivée, tiers, athlète.
 */
import { describe, expect, it } from 'vitest'

import {
  canInsert,
  canSelect,
  canUpdate,
  type FixtureDb,
  type Row,
} from '@/lib/permissions/hasura-permission-eval'

const COACH = 'coach-active'
const OLD_COACH = 'coach-archived'
const STRANGER = 'stranger'
const ATHLETE = 'athlete'

function fixture(): FixtureDb {
  return {
    profiles: [COACH, OLD_COACH, STRANGER, ATHLETE].map((id) => ({ id })),
    coach_clients: [
      { id: 'cc-active', coach_id: COACH, athlete_id: ATHLETE, status: 'active' },
      { id: 'cc-archived', coach_id: OLD_COACH, athlete_id: ATHLETE, status: 'archived' },
    ],
    friendships: [],
    workouts: [{ id: 'w1', user_id: ATHLETE, share_token: null }],
    workout_exercises: [{ id: 'we1', workout_id: 'w1' }],
    sets: [{ id: 's1', workout_exercise_id: 'we1' }],
    workout_heart_rate: [{ id: 'hr1', workout_id: 'w1' }],
    meal_log_entries: [{ id: 'm1', user_id: ATHLETE }],
    weight_entries: [{ id: 'we-1', user_id: ATHLETE }],
    waist_entries: [{ id: 'wa-1', user_id: ATHLETE }],
    user_measurements: [{ id: 'um-1', user_id: ATHLETE }],
    nutrition_settings: [{ id: 'ns-1', user_id: ATHLETE }],
    programs: [
      { id: 'p-active', coach_id: COACH, athlete_id: ATHLETE, status: 'active' },
      { id: 'p-old', coach_id: OLD_COACH, athlete_id: ATHLETE, status: 'active' },
    ],
    program_sessions: [
      { id: 'ps-active', program_id: 'p-active' },
      { id: 'ps-old', program_id: 'p-old' },
    ],
    coach_prescriptions: [
      { id: 'cp-active', coach_id: COACH, athlete_id: ATHLETE },
      { id: 'cp-old', coach_id: OLD_COACH, athlete_id: ATHLETE },
    ],
    coach_prescription_exercises: [
      { id: 'cpe-active', prescription_id: 'cp-active' },
      { id: 'cpe-old', prescription_id: 'cp-old' },
    ],
    coach_prescription_sets: [
      { id: 'cps-active', prescription_exercise_id: 'cpe-active' },
      { id: 'cps-old', prescription_exercise_id: 'cpe-old' },
    ],
  }
}

function row(db: FixtureDb, table: string, id: string): Row {
  const found = db[table]?.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`fixture manquante ${table}/${id}`)
  return found
}

const ATHLETE_DATA: Array<[string, string]> = [
  ['workouts', 'w1'],
  ['workout_exercises', 'we1'],
  ['sets', 's1'],
  ['workout_heart_rate', 'hr1'],
]

/** Données de santé : opt-in athlète par relation (adr-coach-data-sharing-opt-in). */
const HEALTH_DATA: Array<[string, string, 'share_body_metrics' | 'share_nutrition']> = [
  ['weight_entries', 'we-1', 'share_body_metrics'],
  ['waist_entries', 'wa-1', 'share_body_metrics'],
  ['user_measurements', 'um-1', 'share_body_metrics'],
  ['meal_log_entries', 'm1', 'share_nutrition'],
  ['nutrition_settings', 'ns-1', 'share_nutrition'],
]

describe('athlete data visibility', () => {
  it.each(ATHLETE_DATA)('%s: owner and active coach only', (table, id) => {
    const db = fixture()
    const target = row(db, table, id)
    expect(canSelect(db, table, target, ATHLETE)).toBe(true)
    expect(canSelect(db, table, target, COACH)).toBe(true)
    expect(canSelect(db, table, target, OLD_COACH)).toBe(false)
    expect(canSelect(db, table, target, STRANGER)).toBe(false)
  })
})

describe('health data visibility (opt-in)', () => {
  it.each(HEALTH_DATA)('%s: hidden from the active coach until %s', (table, id, flag) => {
    const db = fixture()
    const target = row(db, table, id)
    expect(canSelect(db, table, target, ATHLETE)).toBe(true)
    expect(canSelect(db, table, target, COACH)).toBe(false)

    db.coach_clients = db.coach_clients!.map((link) => ({ ...link, [flag]: true }))
    expect(canSelect(db, table, target, COACH)).toBe(true)
    // Même partagées, les données ne sortent jamais d'une relation archivée.
    expect(canSelect(db, table, target, OLD_COACH)).toBe(false)
    expect(canSelect(db, table, target, STRANGER)).toBe(false)
  })

  it("le coach ne peut pas s'accorder le partage", () => {
    const db = fixture()
    const link = row(db, 'coach_clients', 'cc-active')
    expect(canUpdate(db, 'coach_clients', link, { share_body_metrics: true }, COACH)).toBe(false)
    expect(canUpdate(db, 'coach_clients', link, { share_nutrition: true }, COACH)).toBe(false)
  })
})

describe('coach plan visibility', () => {
  it.each([
    ['programs', 'p-active', 'p-old'],
    ['program_sessions', 'ps-active', 'ps-old'],
    ['coach_prescriptions', 'cp-active', 'cp-old'],
    ['coach_prescription_exercises', 'cpe-active', 'cpe-old'],
    ['coach_prescription_sets', 'cps-active', 'cps-old'],
  ])('%s: athlete only sees the plan of an active coach', (table, activeId, oldId) => {
    const db = fixture()
    expect(canSelect(db, table, row(db, table, activeId), ATHLETE)).toBe(true)
    expect(canSelect(db, table, row(db, table, oldId), ATHLETE)).toBe(false)
    expect(canSelect(db, table, row(db, table, activeId), COACH)).toBe(true)
    // Le coach garde son propre contenu.
    expect(canSelect(db, table, row(db, table, oldId), OLD_COACH)).toBe(true)
    expect(canSelect(db, table, row(db, table, activeId), STRANGER)).toBe(false)
  })
})

describe('coach_clients consent', () => {
  it('coach cannot activate a relation by himself', () => {
    const db = fixture()
    const archived = row(db, 'coach_clients', 'cc-archived')
    expect(canUpdate(db, 'coach_clients', archived, { status: 'active' }, OLD_COACH)).toBe(false)
    expect(canUpdate(db, 'coach_clients', archived, { status: 'pending' }, OLD_COACH)).toBe(true)
  })

  it('coach cannot rewrite the athlete of a relation', () => {
    const db = fixture()
    const link = row(db, 'coach_clients', 'cc-active')
    expect(canUpdate(db, 'coach_clients', link, { athlete_id: STRANGER }, COACH)).toBe(false)
  })

  it('coach can only insert pending invitations without athlete', () => {
    const db = fixture()
    expect(
      canInsert(db, 'coach_clients', { id: 'new', invited_email: 'a@b.c', status: 'pending' }, COACH),
    ).toBe(true)
    expect(
      canInsert(db, 'coach_clients', { id: 'new', invited_email: 'a@b.c', status: 'active' }, COACH),
    ).toBe(false)
    expect(
      canInsert(db, 'coach_clients', { id: 'new', athlete_id: ATHLETE, status: 'pending' }, COACH),
    ).toBe(false)
  })

  it('a stranger cannot touch someone else relation', () => {
    const db = fixture()
    const link = row(db, 'coach_clients', 'cc-active')
    expect(canUpdate(db, 'coach_clients', link, { status: 'archived' }, STRANGER)).toBe(false)
  })
})

describe('program and prescription assignment', () => {
  it.each(['programs', 'coach_prescriptions'])('%s: only to an active client', (table) => {
    const db = fixture()
    const base = table === 'programs' ? { name: 'P', status: 'active' } : { title: 'Séance' }
    expect(canInsert(db, table, { id: 'n1', ...base, athlete_id: ATHLETE }, COACH)).toBe(true)
    expect(canInsert(db, table, { id: 'n2', ...base, athlete_id: null }, COACH)).toBe(true)
    expect(canInsert(db, table, { id: 'n3', ...base, athlete_id: STRANGER }, COACH)).toBe(false)
    expect(canInsert(db, table, { id: 'n4', ...base, athlete_id: ATHLETE }, OLD_COACH)).toBe(false)
  })

  it('coach cannot reassign a program to a non client', () => {
    const db = fixture()
    const program = row(db, 'programs', 'p-active')
    expect(canUpdate(db, 'programs', program, { athlete_id: STRANGER }, COACH)).toBe(false)
    expect(canUpdate(db, 'programs', program, { name: 'Renommé' }, COACH)).toBe(true)
  })
})

describe('coach profile visible to the athlete (P2-01)', () => {
  it('athlete reads the profile of an active coach only', () => {
    const db = fixture()
    // friend_code nul : seule la relation coach ouvre l'accès.
    const coach = { id: COACH, friend_code: null }
    const oldCoach = { id: OLD_COACH, friend_code: null }
    db.profiles = [coach, oldCoach, { id: ATHLETE, friend_code: null }]
    expect(canSelect(db, 'profiles', coach, ATHLETE)).toBe(true)
    expect(canSelect(db, 'profiles', oldCoach, ATHLETE)).toBe(false)
  })
})

describe('coach events (P1-12)', () => {
  it('seul le coach destinataire lit et marque ses notifications', () => {
    const db = fixture()
    const event = { id: 'ev1', coach_id: COACH, athlete_id: ATHLETE, kind: 'workout_completed' }
    db.coach_events = [event]
    expect(canSelect(db, 'coach_events', event, COACH)).toBe(true)
    expect(canSelect(db, 'coach_events', event, ATHLETE)).toBe(false)
    expect(canSelect(db, 'coach_events', event, STRANGER)).toBe(false)
    expect(canUpdate(db, 'coach_events', event, { read_at: '2026-12-16' }, COACH)).toBe(true)
    expect(canUpdate(db, 'coach_events', event, { coach_id: STRANGER }, COACH)).toBe(false)
  })
})

describe('coach_clients côté athlète (P1-15)', () => {
  it("l'athlète ne lit pas les métadonnées d'invitation du coach", () => {
    const db = fixture()
    const link = row(db, 'coach_clients', 'cc-active')
    expect(canSelect(db, 'coach_clients', link, ATHLETE)).toBe(false)
    expect(canSelect(db, 'coach_clients', link, COACH)).toBe(true)
  })

  it("les données de l'athlète restent visibles du coach actif (filtres indépendants)", () => {
    const db = fixture()
    expect(canSelect(db, 'workouts', row(db, 'workouts', 'w1'), COACH)).toBe(true)
    expect(canSelect(db, 'programs', row(db, 'programs', 'p-active'), ATHLETE)).toBe(true)
  })
})
