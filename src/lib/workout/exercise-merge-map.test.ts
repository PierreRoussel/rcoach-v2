import { describe, expect, it, vi, beforeEach } from 'vitest'

import type { ActiveExerciseDraft } from '@/lib/db/dexie'
import type { Exercise } from '@/lib/graphql/operations'
import {
  fetchExerciseMergeMap,
  resetMergeMapFrozenSchemaCache,
  subscribeMergeMapSchemaEvents,
} from '@/lib/graphql/exercise-merge-map-request'
import { reprobeSchemaFlags } from '@/lib/graphql/schema-fallback-reprobe'
import {
  buildExerciseMergeMap,
  canRunMergeRemap,
  mergeRemapNeedsCatalog,
  remapActiveWorkoutDraft,
  remapExerciseIdsDeep,
  resolveHevyExerciseMatch,
  resolveMergeRoot,
} from '@/lib/workout/exercise-merge-map'

const squat = {
  id: 'squat',
  name: 'Squat',
  name_fr: 'Squat',
  muscle_group: 'legs',
  equipment: 'barbell',
  equipment_options: ['barbell', 'dumbbell'],
  tracking_mode: 'auto',
} as unknown as Exercise

const map = buildExerciseMergeMap([
  { old_id: 'squat-db', new_id: 'squat-mid', old_equipment: 'dumbbell', old_tracking_mode: 'weighted' },
  { old_id: 'squat-mid', new_id: 'squat' },
])

function draft(overrides: Partial<ActiveExerciseDraft>): ActiveExerciseDraft {
  return {
    exerciseId: 'squat-db',
    exerciseName: 'Dumbbell Squat',
    muscleGroup: 'legs',
    sets: [{ setIndex: 0, weightKg: 20, reps: 10 }],
    ...overrides,
  } as ActiveExerciseDraft
}

describe('remap fusion', () => {
  it('résout la racine à travers les chaînes, sans boucler', () => {
    expect(resolveMergeRoot('squat-db', map)).toBe('squat')
    const cyclic = buildExerciseMergeMap([
      { old_id: 'a', new_id: 'b' },
      { old_id: 'b', new_id: 'a' },
    ])
    expect(['a', 'b']).toContain(resolveMergeRoot('a', cyclic))
  })

  it('brouillon ancien id : racine, séries intactes, équipement figé si non choisi', () => {
    const row = {
      exercises: [draft({ equipment: null, trackingMode: null })],
      sourceTemplateExerciseLineup: [{ exerciseId: 'squat-db', exerciseName: 'Dumbbell Squat' }],
    }
    const remapped = remapActiveWorkoutDraft(row, new Map([['squat', squat]]), map)
    expect(remapped.exercises[0]).toMatchObject({
      exerciseId: 'squat',
      equipment: 'dumbbell',
      trackingMode: 'weighted',
      sets: row.exercises[0]!.sets,
    })
    // Lineup remappé aussi : pas de dialogue « mettre à jour le modèle ? ».
    expect(remapped.sourceTemplateExerciseLineup?.[0]?.exerciseId).toBe('squat')
  })

  it('lineup : équipement null reste null (pas de dialogue modèle)', () => {
    const row = {
      exercises: [draft({ equipment: 'barbell' })],
      sourceTemplateExerciseLineup: [{ exerciseId: 'squat-db', exerciseName: 'Squat', equipment: null }],
    }
    const remapped = remapActiveWorkoutDraft(row, new Map([['squat', squat]]), map)
    expect(remapped.sourceTemplateExerciseLineup?.[0]).toMatchObject({ exerciseId: 'squat', equipment: null })
  })

  it('ne remplace jamais un choix de l’utilisateur', () => {
    const row = { exercises: [draft({ equipment: 'kettlebell', trackingMode: 'timed' })] }
    const remapped = remapActiveWorkoutDraft(row, new Map([['squat', squat]]), map)
    expect(remapped.exercises[0]).toMatchObject({ equipment: 'kettlebell', trackingMode: 'timed' })
  })

  it('brouillon déjà à jour : même référence', () => {
    const row = { exercises: [draft({ exerciseId: 'squat' })] }
    expect(remapActiveWorkoutDraft(row, new Map(), map)).toBe(row)
  })

  it('charge de file de synchro : exercise_id + équipement non choisi', () => {
    const payload = {
      workout_exercises: {
        data: [
          { exercise_id: 'squat-db', equipment: 'other', sets: { data: [] } },
          { exercise_id: 'bench', equipment: null },
        ],
      },
    }
    expect(remapExerciseIdsDeep(payload, map)).toEqual({
      workout_exercises: {
        data: [
          { exercise_id: 'squat', equipment: 'dumbbell', sets: { data: [] } },
          { exercise_id: 'bench', equipment: null },
        ],
      },
    })
  })
})

describe('fetchExerciseMergeMap', () => {
  beforeEach(() => resetMergeMapFrozenSchemaCache())

  it('colonnes figées absentes : repli old_id/new_id', async () => {
    const run = vi
      .fn()
      .mockRejectedValueOnce(new Error("field 'old_equipment' not found in type: 'exercise_merge_map'"))
      .mockResolvedValueOnce({ exercise_merge_map: [{ old_id: 'a', new_id: 'b' }] })
    await expect(fetchExerciseMergeMap(run)).resolves.toEqual([{ old_id: 'a', new_id: 'b' }])
    expect(run.mock.calls[1]![0]).not.toMatch(/old_equipment/)
  })

  it('autre erreur : remonte (plus avalée)', async () => {
    const run = vi.fn().mockRejectedValue(new Error('exercise_merge_map: permission denied'))
    await expect(fetchExerciseMergeMap(run)).rejects.toThrow('permission denied')
  })

  it('false → true : événements de refetch puis de remap', async () => {
    const events: string[] = []
    const unsubscribe = subscribeMergeMapSchemaEvents((event) => events.push(event))
    const run = vi
      .fn()
      .mockRejectedValueOnce(new Error("field 'old_equipment' not found in type: 'exercise_merge_map'"))
      .mockResolvedValue({ exercise_merge_map: [] })
    await fetchExerciseMergeMap(run)
    reprobeSchemaFlags()
    await fetchExerciseMergeMap(run)
    unsubscribe()
    expect(events).toEqual(['reprobe', 'recover'])
  })
})

describe('resolveHevyExerciseMatch', () => {
  const curl = {
    id: 'curl',
    name: 'Curl',
    name_fr: 'Curl',
    is_public: true,
    equipment: 'barbell',
    equipment_options: ['barbell', 'dumbbell'],
  } as unknown as Exercise

  it('« Dumbbell Curl » → Curl + haltères', () => {
    expect(resolveHevyExerciseMatch('Dumbbell Curl', [curl])).toEqual({
      exercise: curl,
      equipment: 'dumbbell',
    })
  })

  it('« EZ Bar Curl » sur base actuelle → barre', () => {
    expect(resolveHevyExerciseMatch('EZ Bar Curl', [curl])?.equipment).toBe('barbell')
  })

  it('nom inconnu → null', () => {
    expect(resolveHevyExerciseMatch('Nordic Curl', [curl])).toBeNull()
  })
})

describe('catalogue du remap de fusion (chargé seulement si utile)', () => {
  it('pas de brouillon de séance ni de modèle en édition : catalogue non requis', () => {
    expect(mergeRemapNeedsCatalog({ draftExerciseIds: '', hasTemplateEditorDrafts: false })).toBe(false)
  })

  it('brouillon de séance ou modèle en édition : catalogue requis (noms à jour)', () => {
    expect(mergeRemapNeedsCatalog({ draftExerciseIds: 'a|b', hasTemplateEditorDrafts: false })).toBe(true)
    expect(mergeRemapNeedsCatalog({ draftExerciseIds: '', hasTemplateEditorDrafts: true })).toBe(true)
  })

  it('remap lancé dès que la map est là, en attendant le catalogue seulement s’il est requis', () => {
    expect(canRunMergeRemap({ mergeMapSize: 0, needsCatalog: false, catalogSize: 0 })).toBe(false)
    expect(canRunMergeRemap({ mergeMapSize: 2, needsCatalog: false, catalogSize: 0 })).toBe(true)
    expect(canRunMergeRemap({ mergeMapSize: 2, needsCatalog: true, catalogSize: 0 })).toBe(false)
    expect(canRunMergeRemap({ mergeMapSize: 2, needsCatalog: true, catalogSize: 800 })).toBe(true)
  })
})
