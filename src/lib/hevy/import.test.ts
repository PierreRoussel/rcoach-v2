import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  buildHistoryWorkoutInsert,
  collectHistoryExercises,
  parseHevyCsv,
  parseHistoryCsv,
  parseHistoryDate,
} from '@/lib/hevy/import'

const FIXTURE = fs.readFileSync(path.join(process.cwd(), 'e2e/fixtures/hevy-export.csv'), 'utf8')

describe('parseHistoryCsv', () => {
  it('lit un export Hevy anglais (dates « 16 Dec 2026, 18:00 »)', () => {
    const result = parseHistoryCsv(FIXTURE)
    expect(result.format).toBe('hevy')
    expect(result.invalidDateCount).toBe(0)
    expect(result.workouts.map((workout) => workout.title)).toEqual(['Leg Day', 'Push Day'])
    const push = result.workouts[1]!
    expect(push.exercises.map((exercise) => exercise.exerciseName)).toEqual([
      'Bench Press (Barbell)',
      'Lateral Raise (Dumbbell)',
      'Chest Dip',
      'Zzkx Wombat Press',
    ])
    expect(push.exercises[0]!.sets[0]).toMatchObject({ setType: 'warmup', weightKg: 40, reps: 10 })
    expect(push.exercises[0]!.sets[1]).toMatchObject({ rpe: 8 })
    expect(push.exercises[2]!.notes).toBe('Lesté')
  })

  it('lit les dates françaises de l’export RCoach et les formats Strong / ISO', () => {
    expect(parseHistoryDate('18 décembre 2026, 09:05')).not.toBeNull()
    expect(parseHistoryDate('2026-12-18 09:05:00')).not.toBeNull()
    expect(parseHistoryDate('2026-12-18T09:05:00Z')).toBe('2026-12-18T09:05:00.000Z')
    expect(parseHistoryDate('pas une date')).toBeNull()
  })

  it('convertit les livres et les miles de Hevy', () => {
    const csv = [
      'title,start_time,end_time,exercise_title,set_index,set_type,weight_lbs,reps,distance_miles,duration_seconds,rpe',
      'A,"16 Dec 2026, 18:00",,Squat (Barbell),0,normal,220,5,,,',
      'A,"16 Dec 2026, 18:00",,Running,0,normal,,,1,600,',
    ].join('\n')
    const [workout] = parseHevyCsv(csv)
    expect(workout!.exercises[0]!.sets[0]!.weightKg).toBeCloseTo(99.79, 1)
    expect(workout!.exercises[1]!.sets[0]!.distanceKm).toBeCloseTo(1.61, 2)
  })

  it('lit un export Strong (séparateur point-virgule, série W = échauffement)', () => {
    const csv = [
      'Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE',
      '2026-12-15 18:00:00;Haut du corps;1h;Bench Press (Barbell);W;40;10;0;0;;;',
      '2026-12-15 18:00:00;Haut du corps;1h;Bench Press (Barbell);1;80;8;0;0;;;8',
    ].join('\n')
    const result = parseHistoryCsv(csv)
    expect(result.format).toBe('strong')
    const sets = result.workouts[0]!.exercises[0]!.sets
    expect(sets[0]).toMatchObject({ setType: 'warmup', weightKg: 40 })
    expect(sets[1]).toMatchObject({ setType: 'normal', setIndex: 0, rpe: 8 })
  })

  it('compte les séances sans date au lieu de les perdre', () => {
    const csv = 'title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps\nA,???,,Squat,0,normal,100,5'
    expect(parseHistoryCsv(csv)).toMatchObject({ workouts: [], invalidDateCount: 1 })
  })

  it('refuse un fichier qui n’est ni Hevy ni Strong', () => {
    expect(() => parseHistoryCsv('a,b\n1,2')).toThrow(/Hevy ou Strong/)
  })
})

describe('collectHistoryExercises', () => {
  it('liste les exercices distincts, les plus pratiqués d’abord', () => {
    const exercises = collectHistoryExercises(parseHevyCsv(FIXTURE))
    expect(exercises[0]).toEqual({ name: 'Bench Press (Barbell)', workoutCount: 1, setCount: 3 })
    expect(exercises.find((exercise) => exercise.name === 'Zzkx Wombat Press')).toEqual({
      name: 'Zzkx Wombat Press',
      workoutCount: 2,
      setCount: 2,
    })
    expect(exercises).toHaveLength(6)
  })
})

describe('buildHistoryWorkoutInsert', () => {
  it('insère les exercices choisis et rend la liste des ignorés', () => {
    const push = parseHevyCsv(FIXTURE)[1]!
    const { object, skippedExercises } = buildHistoryWorkoutInsert(push, (name) =>
      name.startsWith('Zzkx') ? null : { exerciseId: `id:${name}`, equipment: 'barbell' },
    )
    expect(skippedExercises).toEqual(['Zzkx Wombat Press'])
    expect(object?.workout_exercises.data.map((exercise) => [exercise.sort_order, exercise.exercise_id])).toEqual([
      [0, 'id:Bench Press (Barbell)'],
      [1, 'id:Lateral Raise (Dumbbell)'],
      [2, 'id:Chest Dip'],
    ])
    expect(object?.workout_exercises.data[0]?.sets.data[0]).toMatchObject({ set_type: 'warmup', weight_kg: 40 })
  })

  it('ne crée pas de séance vide', () => {
    const push = parseHevyCsv(FIXTURE)[1]!
    expect(buildHistoryWorkoutInsert(push, () => null).object).toBeNull()
  })
})
