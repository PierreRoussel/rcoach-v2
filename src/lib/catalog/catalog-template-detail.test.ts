import { describe, expect, it } from 'vitest'

import {
  buildCatalogTemplateDetailFromManifest,
  buildCatalogTemplateDetailModel,
  formatCatalogSessionMode,
  formatRestDuration,
} from '@/lib/catalog/catalog-template-detail'
import type {
  CatalogSessionTemplateDetail,
  WorkoutTemplateExercise,
} from '@/lib/graphql/operations'

function makeLine(overrides: Partial<WorkoutTemplateExercise> = {}): WorkoutTemplateExercise {
  return {
    id: 'te-1',
    sort_order: 0,
    exercise_id: 'ex-1',
    superset_id: null,
    default_rest_seconds: 90,
    target_reps: null,
    target_weight_kg: null,
    equipment: null,
    exercise: {
      id: 'ex-1',
      name: 'Overhead Press (Dumbbell)',
      name_fr: 'Développé militaire (haltères)',
      muscle_group: 'shoulders',
      equipment: 'dumbbell',
    } as WorkoutTemplateExercise['exercise'],
    workout_template_sets: [],
    ...overrides,
  }
}

function makeDetail(
  lines: WorkoutTemplateExercise[],
  template: Partial<CatalogSessionTemplateDetail['source_workout_template']> = {},
): CatalogSessionTemplateDetail {
  return {
    id: 'cat-1',
    slug: 'haut-du-corps-intermediaire-40',
    title_fr: 'Haut du corps intermédiaire — 40 min',
    description_fr: 'Épaules, dos et bras.',
    level: 'intermediaire',
    duration_minutes: 40,
    goal_tags: ['prise_masse'],
    sort_order: 20,
    source_workout_template_id: 'tpl-1',
    source_workout_template: {
      id: 'tpl-1',
      name: 'Haut du corps',
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-01T00:00:00.000Z',
      default_rest_seconds: 90,
      session_mode: 'standard',
      workout_template_exercises: lines,
      ...template,
    },
  }
}

describe('formatRestDuration', () => {
  it('formats seconds, round minutes and mixed values', () => {
    expect(formatRestDuration(45)).toBe('45 s')
    expect(formatRestDuration(120)).toBe('2 min')
    expect(formatRestDuration(90)).toBe('1 min 30')
    expect(formatRestDuration(65)).toBe('1 min 05')
  })

  it('returns null for missing or zero rest', () => {
    expect(formatRestDuration(null)).toBeNull()
    expect(formatRestDuration(0)).toBeNull()
  })
})

describe('formatCatalogSessionMode', () => {
  it('labels EMOM with its duration and interval', () => {
    expect(
      formatCatalogSessionMode({
        session_mode: 'emom',
        emom_total_minutes: 12,
        emom_interval_seconds: 60,
        workout_template_exercises: [],
      }),
    ).toBe('EMOM · 12 min · 60s/min')
  })

  it('labels grouped exercises as circuit, otherwise classic', () => {
    expect(
      formatCatalogSessionMode({
        session_mode: 'circuit',
        workout_template_exercises: [makeLine({ superset_id: 1 })],
      }),
    ).toBe('Circuit')
    expect(
      formatCatalogSessionMode({
        session_mode: 'standard',
        workout_template_exercises: [makeLine()],
      }),
    ).toBe('Classique')
  })
})

describe('buildCatalogTemplateDetailModel', () => {
  it('summarizes header, default rest and identical sets', () => {
    const model = buildCatalogTemplateDetailModel(
      makeDetail([
        makeLine({
          workout_template_sets: [
            { set_index: 0, weight_kg: 10, reps: 12, rest_seconds: 60, set_type: 'warmup' },
            { set_index: 1, weight_kg: 20, reps: 10, rest_seconds: 90, set_type: 'normal' },
            { set_index: 2, weight_kg: 20, reps: 10, rest_seconds: 90, set_type: 'normal' },
            { set_index: 3, weight_kg: 20, reps: 10, rest_seconds: 90, set_type: 'normal' },
          ],
        }),
      ]),
    )

    expect(model.title).toBe('Haut du corps intermédiaire — 40 min')
    expect(model.meta).toBe('Intermédiaire · 40 min · Épaules')
    expect(model.goalLabel).toBe('Prise de masse')
    expect(model.sessionModeLabel).toBe('Classique')
    expect(model.defaultRestLabel).toBe('1 min 30')
    expect(model.exercises[0]).toMatchObject({
      name: 'Overhead Press (Dumbbell)',
      nameFr: 'Développé militaire (haltères)',
      equipmentLabel: 'Haltères',
      setsSummary: '3 séries (+1 échauffement) · 10x20kg',
      restLabel: null,
      groupLabel: null,
    })
  })

  it('lists varying sets, timed sets, targets and per-exercise rest', () => {
    const model = buildCatalogTemplateDetailModel(
      makeDetail([
        makeLine({
          id: 'te-b',
          sort_order: 1,
          superset_id: 4,
          default_rest_seconds: 45,
          workout_template_sets: [
            { set_index: 0, weight_kg: null, reps: null, rest_seconds: 45, duration_seconds: 30 },
            { set_index: 1, weight_kg: null, reps: null, rest_seconds: 45, duration_seconds: 40 },
          ],
        }),
        makeLine({ id: 'te-a', sort_order: 0, superset_id: 4, target_reps: 12 }),
        makeLine({ id: 'te-c', sort_order: 2 }),
      ]),
    )

    expect(model.sessionModeLabel).toBe('Circuit')
    expect(model.exercises.map((line) => line.key)).toEqual(['te-a', 'te-b', 'te-c'])
    expect(model.exercises[0]).toMatchObject({
      groupLabel: 'Circuit A',
      setsSummary: 'Objectif : 12 reps',
    })
    expect(model.exercises[1]).toMatchObject({
      groupLabel: 'Circuit A',
      setsSummary: '2 séries · 30s, 40s',
      restLabel: '45 s',
    })
    expect(model.exercises[2].setsSummary).toBe('Séries libres')
  })
})

describe('buildCatalogTemplateDetailFromManifest', () => {
  it('lists manifest exercises with muscle labels and no sets', () => {
    const model = buildCatalogTemplateDetailFromManifest({
      slug: 'full-body-debutant-30',
      title_fr: 'Full body débutant — 30 min',
      description_fr: 'Séance courte.',
      level: 'debutant',
      duration_minutes: 30,
      goal_tags: ['full_body'],
      exercises: [{ name_fr: 'Rowing haltère', muscle_group: 'back' }],
    })

    expect(model.source).toBe('manifest')
    expect(model.defaultRestLabel).toBeNull()
    expect(model.exercises).toEqual([
      expect.objectContaining({ name: 'Rowing haltère', muscleLabel: 'Dos', setsSummary: '' }),
    ])
  })
})

describe('prescription enrichie', () => {
  const set = { weight_kg: null, rest_seconds: 90, set_type: 'normal' as const }

  it('affiche la fourchette de reps et la consigne', () => {
    const model = buildCatalogTemplateDetailModel(
      makeDetail([
        makeLine({
          notes: ' Dos plat. ',
          workout_template_sets: [0, 1, 2].map((set_index) => ({ ...set, set_index, reps: 8, reps_max: 12 })),
        }),
      ]),
    )
    expect(model.exercises[0].setsSummary).toBe('3 séries · 8–12 reps')
    expect(model.exercises[0].notes).toBe('Dos plat.')
  })

  it('exclut la ligne « Échauffement » du résumé musculaire', () => {
    const warmUp = makeLine({
      id: 'te-0',
      exercise: { id: 'ex-0', name: 'Warm Up', muscle_group: 'full_body' } as WorkoutTemplateExercise['exercise'],
    })
    const model = buildCatalogTemplateDetailModel(makeDetail([warmUp, makeLine({ sort_order: 1 })]))
    expect(model.meta).toBe('Intermédiaire · 40 min · Épaules')
  })

  it("n'annonce pas de repos en EMOM", () => {
    const model = buildCatalogTemplateDetailModel(makeDetail([makeLine()], { session_mode: 'emom' }))
    expect(model.defaultRestLabel).toBeNull()
  })
})
