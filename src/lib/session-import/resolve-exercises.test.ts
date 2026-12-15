import { describe, expect, it } from 'vitest'

import type { Exercise } from '@/lib/graphql/operations'
import {
  expandAbbreviation,
  inferTrackingMode,
  jaroWinkler,
  normalizeImportName,
  resolveImportedExercise,
} from '@/lib/session-import/resolve-exercises'

function exercise(id: string, name: string, nameFr: string, equipment = 'barbell', options?: string[]): Exercise {
  return {
    id,
    name,
    name_fr: nameFr,
    muscle_group: 'chest',
    equipment,
    equipment_options: options ?? [equipment],
    is_public: true,
  }
}

const catalog = [
  exercise('bench', 'Bench Press', 'Développé couché', 'barbell', ['barbell', 'dumbbell']),
  exercise('incline', 'Incline Bench Press', 'Développé incliné', 'barbell', ['barbell', 'dumbbell']),
  exercise('rdl', 'Romanian Deadlift', 'Soulevé de terre roumain'),
  exercise('deadlift', 'Deadlift', 'Soulevé de terre'),
  exercise('squat', 'Squat', 'Squat'),
  exercise('lateral', 'Lateral Raise', 'Élévations latérales', 'dumbbell'),
]

const read = (raw: string, extra: { normalized_name_en?: string; equipment_hint?: null } = {}) => ({
  raw_name: raw,
  normalized_name_en: extra.normalized_name_en ?? '',
  equipment_hint: null,
})

describe('resolveImportedExercise', () => {
  it('trouve une correspondance exacte en français', () => {
    const result = resolveImportedExercise(read('Développé couché'), catalog)
    expect(result).toMatchObject({ status: 'sure', via: 'exact' })
    expect(result.exercise?.id).toBe('bench')
  })

  it('utilise le nom anglais normalisé', () => {
    const result = resolveImportedExercise(read('Mvt bizarre', { normalized_name_en: 'Romanian Deadlift' }), catalog)
    expect(result.exercise?.id).toBe('rdl')
  })

  it('développe les abréviations FR', () => {
    expect(expandAbbreviation('SDT')).toBe('soulevé de terre')
    expect(resolveImportedExercise(read('RDL'), catalog).exercise?.id).toBe('rdl')
    expect(resolveImportedExercise(read('DC'), catalog).exercise?.id).toBe('bench')
  })

  it('déduit l’équipement depuis le nom lu', () => {
    const result = resolveImportedExercise(read('DC haltères'), catalog)
    expect(result.exercise?.id).toBe('bench')
    expect(result.equipment).toBe('dumbbell')
  })

  it('ignore l’équipement écrit dans les noms (lu ou catalogue)', () => {
    const legacy = [
      exercise('curl', 'Bicep Curl (Barbell)', 'Curl biceps (barre)', 'barbell', ['barbell', 'dumbbell']),
      exercise('row', 'Bent Over Row', 'Rowing buste penché', 'barbell', ['barbell', 'dumbbell']),
    ]
    const curl = resolveImportedExercise(read('Curl biceps haltères'), legacy)
    expect(curl).toMatchObject({ status: 'sure' })
    expect(curl.exercise?.id).toBe('curl')
    expect(curl.equipment).toBe('dumbbell')

    const row = resolveImportedExercise(read('Rowing buste penché (barre)'), legacy)
    expect(row.exercise?.id).toBe('row')
    expect(row.equipment).toBe('barbell')
  })

  it('applique les alias utilisateur en priorité', () => {
    const result = resolveImportedExercise(read('Mon truc'), catalog, [
      { alias_normalized: normalizeImportName('Mon truc'), exercise_id: 'squat', equipment: null },
    ])
    expect(result).toMatchObject({ status: 'sure', via: 'alias' })
    expect(result.exercise?.id).toBe('squat')
  })

  it('demande confirmation sur une faute de frappe', () => {
    const result = resolveImportedExercise(read('Elevation laterale'), catalog)
    expect(['sure', 'confirm']).toContain(result.status)
    expect(result.candidates[0]?.exercise.id).toBe('lateral')
  })

  it('déclare inconnu un exercice absent', () => {
    const result = resolveImportedExercise(read('Zzkx wombat'), catalog)
    expect(result.status).toBe('unknown')
    expect(result.exercise).toBeNull()
  })
})

describe('outils', () => {
  it('jaroWinkler est symétrique et borné', () => {
    expect(jaroWinkler('squat', 'squat')).toBe(1)
    expect(jaroWinkler('abc', 'xyz')).toBe(0)
    expect(jaroWinkler('martha', 'marhta')).toBeCloseTo(jaroWinkler('marhta', 'martha'))
  })

  it('déduit le mode de suivi des séries', () => {
    const base = { duration_seconds: null, distance_m: null, weight_kg: null, reps: null }
    expect(inferTrackingMode([{ ...base, distance_m: 500 }], null)).toBe('cardio')
    expect(inferTrackingMode([{ ...base, duration_seconds: 60 }], null)).toBe('timed')
    expect(inferTrackingMode([{ ...base, duration_seconds: 60, weight_kg: 20 }], null)).toBe('loaded_timed')
    expect(inferTrackingMode([{ ...base, reps: 8 }], 'weighted')).toBe('weighted')
  })
})
