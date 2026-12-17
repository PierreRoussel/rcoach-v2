import { describe, expect, it } from 'vitest'

import { parseHevyCsv } from '@/lib/hevy/import'
import {
  buildBodyMetricsCsv,
  buildExportFiles,
  buildExportJson,
  buildMealLogCsv,
  buildWorkoutSetsCsv,
  EXPORT_FILE_NAMES,
  exportArchiveFilename,
} from '@/lib/legal/data-export/build-export'
import type { RawExportData } from '@/lib/legal/data-export/export-types'

function sampleData(): RawExportData {
  return {
    account: {
      id: 'user-1',
      email: 'athlete@example.com',
      display_name: 'Élodie',
      locale: 'fr',
      email_verified: true,
      created_at: '2026-01-01T08:00:00.000Z',
    },
    profile: { id: 'user-1', display_name: 'Élodie' },
    heart_rate_settings: { birth_year: 1990, max_heart_rate_override: null },
    measurements: { sex: 'female', height_cm: 168 },
    weight_goal: { target_weight_kg: 60 },
    nutrition_settings: { daily_calorie_target: 2100 },
    weight_entries: [
      { id: 'w2', weight_kg: 61.4, logged_at: '2026-12-10T07:00:00.000Z', source: 'manual' },
    ],
    waist_entries: [
      { id: 't1', waist_cm: 72, logged_at: '2026-12-01T07:00:00.000Z', source: null },
    ],
    workouts: [
      {
        id: 'wk1',
        title: 'Haut du corps',
        started_at: '2026-12-15T17:00:00.000Z',
        ended_at: '2026-12-15T18:05:00.000Z',
        notes: 'Bonne séance, "légère"',
        session_mode: 'standard',
        created_at: '2026-12-15T17:00:00.000Z',
        heart_rate: {
          avg_bpm: 132,
          max_bpm: 171,
          reference_max_bpm: 186,
          zone_minutes: { z2: 20 },
          per_minute: [120, 130],
        },
        workout_exercises: [
          {
            sort_order: 0,
            superset_id: null,
            notes: null,
            exercise: { name: 'Bench Press (Barbell)', name_fr: 'Développé couché' },
            sets: [
              {
                set_index: 0,
                set_type: 'warmup',
                weight_kg: 40,
                reps: 10,
                distance_km: null,
                duration_seconds: null,
                rpe: null,
                completed_at: null,
              },
              {
                set_index: 1,
                set_type: 'normal',
                weight_kg: 62.5,
                reps: 8,
                distance_km: null,
                duration_seconds: null,
                rpe: 8.5,
                completed_at: null,
              },
            ],
          },
        ],
      },
    ],
    meal_log: [
      {
        id: 'm1',
        logged_date: '2026-12-15',
        meal_type: 'breakfast',
        custom_name: null,
        quantity_g: 150.5,
        servings: null,
        calories: 210,
        carbs_g: 30,
        protein_g: 8,
        fat_g: 5.2,
        created_at: null,
        food: { name: 'Flocons d’avoine, complets', brand: 'Quaker' },
      },
      {
        id: 'm2',
        logged_date: '2026-12-15',
        meal_type: 'dinner',
        custom_name: '=Gâteau maison',
        quantity_g: null,
        servings: 1,
        calories: 350,
        carbs_g: null,
        protein_g: null,
        fat_g: null,
        created_at: null,
        food: null,
      },
    ],
    custom_foods: [{ id: 'f1', name: 'Gâteau maison' }],
    food_favorites: [],
    workout_templates: [{ id: 'tpl1', name: 'Push' }],
    scheduled_sessions: [],
    friendships: [{ id: 'fr1', status: 'accepted' }],
    feed_posts: [],
    badges: [{ badge_key: 'first_workout' }],
    subscriptions: [],
    local_health_data_consent_at: '2026-11-02T10:00:00.000Z',
  }
}

const NOW = new Date('2026-12-18T09:10:00.000Z')

describe('buildExportJson', () => {
  it('regroupe toutes les sections attendues par domaine', () => {
    const json = buildExportJson(sampleData(), NOW)
    expect(Object.keys(json)).toEqual(
      expect.arrayContaining([
        'account',
        'profile',
        'consents',
        'goals',
        'body',
        'heart_rate_settings',
        'workouts',
        'workout_templates',
        'nutrition',
        'social',
        'subscriptions',
        'counts',
      ]),
    )
    expect(json.format).toBe('rcoach-export')
    expect(json.generated_at).toBe('2026-12-18T09:10:00.000Z')
    expect(json.consents.health_data_consent_at_on_this_device).toBe('2026-11-02T10:00:00.000Z')
    expect(json.workouts[0]?.heart_rate?.avg_bpm).toBe(132)
    expect(json.nutrition.custom_foods).toHaveLength(1)
    expect(json.counts).toMatchObject({ workouts: 1, sets: 2, meal_log_entries: 2, weight_entries: 1 })
  })
})

describe('buildWorkoutSetsCsv', () => {
  it('produit une ligne par série au format Hevy', () => {
    const lines = buildWorkoutSetsCsv(sampleData().workouts).trimEnd().split('\r\n')
    expect(lines[0]).toBe(
      'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe',
    )
    expect(lines).toHaveLength(3)
    expect(lines[2]).toContain('"Bonne séance, ""légère"""')
    expect(lines[2]).toContain('Bench Press (Barbell),,,1,normal,62.5,8,,,8.5')
  })

  it("se réimporte avec l'import Hevy de RCoach (réversibilité)", () => {
    const [workout] = parseHevyCsv(buildWorkoutSetsCsv(sampleData().workouts))
    expect(workout?.title).toBe('Haut du corps')
    expect(workout?.startedAt).toBe('2026-12-15T17:00:00.000Z')
    expect(workout?.exercises[0]?.exerciseName).toBe('Bench Press (Barbell)')
    expect(workout?.exercises[0]?.sets).toEqual([
      expect.objectContaining({ setIndex: 0, setType: 'warmup', weightKg: 40, reps: 10 }),
      expect.objectContaining({ setIndex: 1, setType: 'normal', weightKg: 62.5, rpe: 8.5 }),
    ])
  })
})

describe('buildMealLogCsv', () => {
  it('écrit un CSV tableur français lisible, accents et formules protégés', () => {
    const csv = buildMealLogCsv(sampleData().meal_log)
    const lines = csv.replace('\uFEFF', '').trimEnd().split('\r\n')
    expect(lines[0]).toBe(
      'Date;Repas;Aliment;Marque;Quantité (g);Portions;Calories (kcal);Glucides (g);Protéines (g);Lipides (g)',
    )
    expect(lines[1]).toBe('2026-12-15;Petit-déjeuner;Flocons d’avoine, complets;Quaker;150,5;;210;30;8;5,2')
    expect(lines[2]).toBe("2026-12-15;Dîner;'=Gâteau maison;;;1;350;;;")
  })
})

describe('buildBodyMetricsCsv', () => {
  it('fusionne pesées et tours de taille par ordre chronologique', () => {
    const lines = buildBodyMetricsCsv(sampleData()).replace('\uFEFF', '').trimEnd().split('\r\n')
    expect(lines[0]).toBe('Date;Mesure;Valeur;Unité;Source')
    expect(lines[1]).toContain(';Tour de taille;72;cm;')
    expect(lines[2]).toContain(';Poids;61,4;kg;manual')
  })
})

describe('buildExportFiles', () => {
  it("contient le JSON, les CSV et un fichier LISEZMOI", () => {
    const files = buildExportFiles(sampleData(), NOW)
    expect(files.map((file) => file.path)).toEqual([
      EXPORT_FILE_NAMES.readme,
      EXPORT_FILE_NAMES.json,
      EXPORT_FILE_NAMES.workoutSets,
      EXPORT_FILE_NAMES.mealLog,
      EXPORT_FILE_NAMES.bodyMetrics,
    ])
    const json = JSON.parse(files[1]?.content ?? '{}') as { account: { email: string } }
    expect(json.account.email).toBe('athlete@example.com')
  })

  it('nomme l’archive avec la date du jour', () => {
    expect(exportArchiveFilename(new Date(2026, 11, 18, 9, 10))).toBe('rcoach-export-2026-12-18.zip')
  })
})
