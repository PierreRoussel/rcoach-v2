import { describe, expect, it } from 'vitest'

import type { ActiveExerciseDraft, ActiveSetDraft } from '@/lib/db/dexie'
import { activeExercisesToTemplateDrafts } from '@/lib/workout/active-to-template'
import { adjustmentLevelOfDraft, applyLevelToExercises } from '@/lib/workout/session-level'

const DONE = '2026-12-28T10:00:00.000Z'
const set = (setIndex: number, patch: Partial<ActiveSetDraft> = {}): ActiveSetDraft => ({
  setIndex, setType: 'normal', weightKg: 60, reps: 8, durationSeconds: null, restSeconds: 90, completedAt: null, ...patch,
})
const line = (sets: ActiveSetDraft[], patch: Partial<ActiveExerciseDraft> = {}): ActiveExerciseDraft => ({
  lineKey: 'a', exerciseId: 'squat', exerciseName: 'Squat', equipment: 'barbell', trackingMode: 'auto', sets, ...patch,
})
const values = (exercise: ActiveExerciseDraft) => exercise.sets.map((s) => [s.weightKg, s.reps])
const three = () => [line([set(0), set(1), set(2), set(3)])]

describe('niveau de la séance', () => {
  it('allège, adoucit, puis rétablit exactement les valeurs prévues', () => {
    const light = applyLevelToExercises(three(), 'planned', 'light')
    expect(values(light[0]!)).toEqual(Array(4).fill([52.5, 8]))
    const easy = applyLevelToExercises(light, 'light', 'easy')
    expect(values(easy[0]!)).toEqual(Array(2).fill([47.5, 8]))
    const back = applyLevelToExercises(easy, 'easy', 'planned')
    expect(values(back[0]!)).toEqual(Array(4).fill([60, 8]))
    expect(back[0]!.sets.map((s) => s.setIndex)).toEqual([0, 1, 2, 3])
    expect(back[0]!.sets.every((s) => s.adjustedLevel === undefined)).toBe(true)
  })

  it('ne touche jamais une série validée', () => {
    const started = [line([set(0, { weightKg: 65, reps: 6, completedAt: DONE }), set(1), set(2), set(3)])]
    const easy = applyLevelToExercises(started, 'planned', 'easy')
    expect(values(easy[0]!)).toEqual([[65, 6], [47.5, 8]])
    expect(easy[0]!.sets[0]).toMatchObject({ completedAt: DONE })
    expect(easy[0]!.sets[0]!.adjustedLevel).toBeUndefined()
    expect(values(applyLevelToExercises(easy, 'easy', 'planned')[0]!)).toEqual([[65, 6], [60, 8], [60, 8], [60, 8]])
  })

  it('respecte ce que la personne a changé, ajouté ou supprimé', () => {
    const light = applyLevelToExercises(three(), 'planned', 'light')
    const edited = [{ ...light[0]!, sets: [
      { ...light[0]!.sets[0]!, weightKg: 40 }, // saisie à la main
      light[0]!.sets[1]!, // la 3e et la 4e sont supprimées
      set(2, { weightKg: 30 }), // ajoutée
    ] }]
    expect(values(applyLevelToExercises(edited, 'light', 'planned')[0]!)).toEqual([[40, 8], [60, 8], [30, 8]])
  })

  it('garde les séries d’un superset et baisse le % du 1RM', () => {
    const superset = applyLevelToExercises([line([set(0), set(1), set(2)], { supersetId: 0 })], 'planned', 'easy')
    expect(superset[0]!.sets).toHaveLength(3)
    const percent = applyLevelToExercises([line([set(0, { weightKg: null, targetPercent1rm: 80 })])], 'planned', 'light')
    expect(percent[0]!.sets[0]).toMatchObject({ weightKg: null, targetPercent1rm: 72 })
  })

  it('réduit la durée d’un gainage, pas une charge absente', () => {
    const plank = applyLevelToExercises([line([set(0, { weightKg: null, reps: null, durationSeconds: 60 })], { exerciseName: 'Plank', equipment: 'bodyweight' })], 'planned', 'light')
    expect(plank[0]!.sets[0]).toMatchObject({ durationSeconds: 50, weightKg: null })
  })

  it('EMOM : baisse la cible, puis la rétablit', () => {
    const emom = [line([], { targetReps: 10, targetWeightKg: 60 })]
    const light = applyLevelToExercises(emom, 'planned', 'light', 'emom')
    expect(light[0]).toMatchObject({ targetReps: 10, targetWeightKg: 52.5 })
    expect(applyLevelToExercises(light, 'light', 'planned', 'emom')[0]).toMatchObject({ targetReps: 10, targetWeightKg: 60 })
  })
})

describe('marqueur enregistré', () => {
  it('ne compte que les séries validées, au niveau le plus léger', () => {
    const light = applyLevelToExercises(three(), 'planned', 'light')
    expect(adjustmentLevelOfDraft({ exercises: light, sessionLevel: 'light' })).toBeNull()
    light[0]!.sets[0]!.completedAt = DONE
    expect(adjustmentLevelOfDraft({ exercises: light, sessionLevel: 'light' })).toBe('light')
    const easy = applyLevelToExercises(light, 'light', 'easy')
    easy[0]!.sets[1]!.completedAt = DONE
    expect(adjustmentLevelOfDraft({ exercises: easy, sessionLevel: 'easy' })).toBe('easy')
    // Revenir à « comme prévu » n'efface pas ce qui a été fait plus léger.
    expect(adjustmentLevelOfDraft({ exercises: applyLevelToExercises(easy, 'easy', 'planned'), sessionLevel: 'planned' })).toBe('easy')
    expect(adjustmentLevelOfDraft({ exercises: three(), sessionMode: 'emom', sessionLevel: 'light' })).toBe('light')
  })

  it('un modèle mis à jour garde les charges et séries prévues', () => {
    const easy = applyLevelToExercises(three(), 'planned', 'easy')
    const template = activeExercisesToTemplateDrafts(easy, 90)
    expect(template[0]!.sets.map((s) => s.weightKg)).toEqual([60, 60, 60, 60])
  })
})
