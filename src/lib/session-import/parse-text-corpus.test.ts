/**
 * Corpus d'écritures libres : chaque ligne doit être comprise par le parseur local.
 * Ajouter ici toute nouvelle façon d'écrire remontée par les utilisateurs.
 */
import { describe, expect, it } from 'vitest'

import { parseSessionText } from '@/lib/session-import/parse-text'
import type { ImportedSet } from '@/lib/session-import/schema'

type Expected = {
  name: string
  sets: number
  set?: Partial<ImportedSet>
  /** Valeur attendue pour chaque série, dans l'ordre. */
  each?: Partial<Record<keyof ImportedSet, unknown[]>>
  rest?: number | null
  notes?: string | null
}

function single(line: string) {
  const session = parseSessionText(`Séance\n${line}`)
  expect(session.unparsed_lines, `non compris : ${line}`).toEqual([])
  expect(session.blocks, line).toHaveLength(1)
  return session.blocks[0]!.exercises[0]!
}

const CASES: Array<[string, Expected]> = [
  // Séries × reps
  ['Squat 4x8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4X8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4 x 8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4*8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4×8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat : 4x8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat - 4x8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['1. Squat 4x8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['4x8 squat', { name: 'squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4 séries de 8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4 séries 8 reps', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4 séries de 8 répétitions', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4 sets of 8', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 8 reps x 4', { name: 'Squat', sets: 4, set: { reps: 8 } }],
  ['Squat 4x8-10', { name: 'Squat', sets: 4, set: { reps: 8, reps_max: 10 } }],
  ['Squat 4x8 à 10', { name: 'Squat', sets: 4, set: { reps: 8, reps_max: 10 } }],
  ['Squat 4 séries de 8 à 12 reps', { name: 'Squat', sets: 4, set: { reps: 8, reps_max: 12 } }],
  ['Squat 12/10/8/6', { name: 'Squat', sets: 4, each: { reps: [12, 10, 8, 6] } }],
  ['Squat 12-10-8-6', { name: 'Squat', sets: 4, each: { reps: [12, 10, 8, 6] } }],
  ['Squat 12,10,8', { name: 'Squat', sets: 3, each: { reps: [12, 10, 8] } }],
  ['Tractions 3xmax', { name: 'Tractions', sets: 3, set: { is_amrap: true } }],
  ['Tractions 3 x max', { name: 'Tractions', sets: 3, set: { is_amrap: true } }],
  ['Tractions 3 séries max', { name: 'Tractions', sets: 3, set: { is_amrap: true } }],
  ['Tractions 3xAMRAP', { name: 'Tractions', sets: 3, set: { is_amrap: true } }],
  ['Pompes 3x15+', { name: 'Pompes', sets: 3, set: { reps: 15, is_amrap: true } }],

  // Charges
  ['Squat 4x8 @80kg', { name: 'Squat', sets: 4, set: { weight_kg: 80 } }],
  ['Squat 4x8 80kg', { name: 'Squat', sets: 4, set: { weight_kg: 80 } }],
  ['Squat 4x8 80 kg', { name: 'Squat', sets: 4, set: { weight_kg: 80 } }],
  ['Squat 4x8 à 80kg', { name: 'Squat', sets: 4, set: { weight_kg: 80 } }],
  ['Squat 4x8 avec 80kg', { name: 'Squat', sets: 4, set: { weight_kg: 80 } }],
  ['Squat 4x8 (80kg)', { name: 'Squat', sets: 4, set: { weight_kg: 80 } }],
  ['Squat 4x8 -> 80kg', { name: 'Squat', sets: 4, set: { weight_kg: 80 } }],
  ['Squat 80kg 4x8', { name: 'Squat', sets: 4, set: { weight_kg: 80, reps: 8 } }],
  ['Squat 4x8 @ 80,5 kg', { name: 'Squat', sets: 4, set: { weight_kg: 80.5 } }],
  ['Squat 4x8 @ 185 lbs', { name: 'Squat', sets: 4, set: { weight_kg: 84, weight_unit_source: 'lb' } }],
  ['Squat 4x8 75%', { name: 'Squat', sets: 4, set: { target_percent_1rm: 75 } }],
  ['Squat 4x8 @75% 1RM', { name: 'Squat', sets: 4, set: { target_percent_1rm: 75 } }],
  ['Squat 3x8 60/70/80kg', { name: 'Squat', sets: 3, each: { weight_kg: [60, 70, 80] } }],
  ['Squat 60kg x 5, 70kg x 5, 80kg x 3', { name: 'Squat', sets: 3, each: { weight_kg: [60, 70, 80], reps: [5, 5, 3] } }],
  ['Squat 5x60kg, 5x70kg, 3x80kg', { name: 'Squat', sets: 3, each: { weight_kg: [60, 70, 80], reps: [5, 5, 3] } }],
  ['SDT 1x5 140, 1x3 150', { name: 'SDT', sets: 2, each: { reps: [5, 3], weight_kg: [140, 150] } }],
  ['Dips lestés 3x8 +10kg', { name: 'Dips lestés', sets: 3, set: { weight_kg: 10 } }],
  ['Pompes 3x15 PDC', { name: 'Pompes', sets: 3, set: { reps: 15, weight_kg: null } }],

  // Intensité, tempo, repos
  ['Squat 4x8 RPE 8', { name: 'Squat', sets: 4, set: { target_rpe: 8 } }],
  ['Squat 4x8 RPE8', { name: 'Squat', sets: 4, set: { target_rpe: 8 } }],
  ['Squat 4x8 @RPE 8,5', { name: 'Squat', sets: 4, set: { target_rpe: 8.5 } }],
  ['Squat 4x8 RPE 7-8', { name: 'Squat', sets: 4, set: { target_rpe: 7 } }],
  ['Squat 4x8 RIR 2', { name: 'Squat', sets: 4, set: { target_rpe: 8 } }],
  ['Squat 4x8 tempo 3-1-1-0', { name: 'Squat', sets: 4, set: { tempo: '3110' } }],
  ['Squat 4x8 (3010)', { name: 'Squat', sets: 4, set: { tempo: '3010' } }],
  ['Squat 4x8 repos 90s', { name: 'Squat', sets: 4, rest: 90 }],
  ['Squat 4x8 repos 90"', { name: 'Squat', sets: 4, rest: 90 }],
  ["Squat 4x8 récup 2'", { name: 'Squat', sets: 4, rest: 120 }],
  ['Squat 4x8 r: 1min30', { name: 'Squat', sets: 4, rest: 90 }],
  ['Squat 4x8 2 min de repos', { name: 'Squat', sets: 4, rest: 120 }],
  ['Squat 4x8 rest 2min', { name: 'Squat', sets: 4, rest: 120 }],
  ['Squat - 5x5 - 100kg - récup 3min', { name: 'Squat', sets: 5, set: { weight_kg: 100 }, rest: 180 }],

  // Durées, distances, intervalles
  ['Gainage 3x45s', { name: 'Gainage', sets: 3, set: { duration_seconds: 45, reps: null } }],
  ['Planche 3 x 1min', { name: 'Planche', sets: 3, set: { duration_seconds: 60, reps: null } }],
  ['Chaise 3 x 30 sec', { name: 'Chaise', sets: 3, set: { duration_seconds: 30, reps: null } }],
  ['Gainage 1 min 30', { name: 'Gainage', sets: 1, set: { duration_seconds: 90 } }],
  ['Course 5 km', { name: 'Course', sets: 1, set: { distance_m: 5000 } }],
  ['Rameur 2000m', { name: 'Rameur', sets: 1, set: { distance_m: 2000 } }],
  ['Vélo 20 min', { name: 'Vélo', sets: 1, set: { duration_seconds: 1200 } }],
  ['Sprint 6x200m', { name: 'Sprint', sets: 6, set: { distance_m: 200, reps: null } }],
  ['Burpees 30s on / 30s off x8', { name: 'Burpees', sets: 8, set: { duration_seconds: 30, rest_seconds: 30 } }],
  ['Corde à sauter 40" effort 20" récup 6 tours', { name: 'Corde à sauter', sets: 6, set: { duration_seconds: 40, rest_seconds: 20 } }],
  ['Tabata pompes', { name: 'pompes', sets: 8, set: { duration_seconds: 20, rest_seconds: 10 } }],

  // Unilatéral et notes
  ['Fentes 3x12/jambe', { name: 'Fentes', sets: 3, set: { reps: 12 }, notes: 'par côté' }],
  ['Fentes 3x12 par jambe', { name: 'Fentes', sets: 3, set: { reps: 12 }, notes: 'par côté' }],
  ['Curl 3x10 chaque bras', { name: 'Curl', sets: 3, set: { reps: 10 }, notes: 'par côté' }],
  ['Squat 4x8 (pause en bas)', { name: 'Squat', sets: 4, notes: 'pause en bas' }],
  ['Squat 4x8 // coudes serrés', { name: 'Squat', sets: 4, notes: 'coudes serrés' }],
]

describe('corpus d’écritures', () => {
  for (const [line, expected] of CASES) {
    it(line, () => {
      const exercise = single(line)
      expect(exercise.raw_name).toBe(expected.name)
      expect(exercise.sets).toHaveLength(expected.sets)
      if (expected.set) {
        for (const set of exercise.sets) expect(set).toMatchObject(expected.set)
      }
      for (const [key, values] of Object.entries(expected.each ?? {})) {
        expect(exercise.sets.map((set) => set[key as keyof ImportedSet])).toEqual(values)
      }
      if (expected.rest !== undefined) {
        const rest = exercise.rest_seconds ?? exercise.sets[0]!.rest_seconds
        expect(rest).toBe(expected.rest)
      }
      if (expected.notes !== undefined) expect(exercise.notes).toBe(expected.notes)
    })
  }
})

describe('structure de séance', () => {
  it('section échauffement : les lignes suivantes sont des séries d’échauffement', () => {
    const session = parseSessionText(`Échauffement :
Squat 2x10 @40kg
Corps de séance :
Squat 4x5 @100kg`)
    expect(session.unparsed_lines).toEqual([])
    expect(session.blocks[0]!.exercises[0]!.sets.every((set) => set.set_type === 'warmup')).toBe(true)
    expect(session.blocks[1]!.exercises[0]!.sets.every((set) => set.set_type === 'normal')).toBe(true)
  })

  it('repos global écrit de plusieurs façons', () => {
    for (const line of ['Repos 1m30 entre les séries', 'Récup : 90 s', '90s de repos entre chaque série', 'Rest 90 sec']) {
      expect(parseSessionText(`${line}\nSquat 3x5`).global_rest_seconds, line).toBe(90)
    }
  })

  it('superset écrit « SS: » sur la même ligne ou avec « & »', () => {
    const a = parseSessionText('SS: Curl 3x10 / Extension 3x10')
    expect(a.blocks[0]!.kind).toBe('superset')
    expect(a.blocks[0]!.exercises).toHaveLength(2)
    const b = parseSessionText('Curl 3x10 & Extension 3x10')
    expect(b.blocks[0]!.exercises).toHaveLength(2)
  })

  it('circuit « 3 tours de : » puis exercices', () => {
    const session = parseSessionText(`3 tours de :
- 10 burpees
- 15 squats
- 20 mountain climbers`)
    expect(session.unparsed_lines).toEqual([])
    expect(session.blocks[0]!.exercises.map((exercise) => exercise.sets.length)).toEqual([3, 3, 3])
  })

  it('EMOM sous différentes formes', () => {
    expect(parseSessionText('EMOM 10 min\n5 tractions').session_mode).toBe('emom')
    const otm = parseSessionText('Toutes les minutes pendant 12 min :\n5 tractions')
    expect(otm.session_mode).toBe('emom')
    expect(otm.emom_total_minutes).toBe(12)
  })
})

describe('séance complète écrite librement', () => {
  it('comprend un message de coach mélangeant les styles', () => {
    const session = parseSessionText(`Séance Jambes – lundi 💪
Échauffement :
- 10 min vélo
- Squat 2x10 à vide
Corps de séance :
1) Squat 5x5 à 100kg, récup 3'
2) SDT roumain 4 séries de 8 à 10 reps @ 80kg (dos plat)
A1. Fentes 3x12/jambe 2x16kg
A2. Gainage 3x45s
Leg curl 3x12-15 RIR 2
Finisher :
pompes x10
traction x5
4 boucles
Mollets 4×15 tempo 2-1-1-0`)
    expect(session.unparsed_lines).toEqual([])
    expect(session.title).toBe('Séance Jambes – lundi')
    const names = session.blocks.flatMap((block) => block.exercises.map((exercise) => exercise.raw_name))
    expect(names).toEqual([
      'vélo', 'Squat', 'Squat', 'SDT roumain', 'Fentes', 'Gainage', 'Leg curl', 'pompes', 'traction', 'Mollets',
    ])
    const [bike, warmSquat, squat, rdl, lunges] = session.blocks.flatMap((block) => block.exercises)
    expect(bike!.sets[0]).toMatchObject({ duration_seconds: 600, set_type: 'warmup' })
    expect(warmSquat!.sets.every((set) => set.set_type === 'warmup')).toBe(true)
    expect(squat!.sets).toHaveLength(5)
    expect(squat!.sets[0]).toMatchObject({ weight_kg: 100, set_type: 'normal' })
    expect(squat!.rest_seconds).toBe(180)
    expect(rdl!.sets[0]).toMatchObject({ reps: 8, reps_max: 10, weight_kg: 80 })
    expect(rdl!.notes).toBe('dos plat')
    expect(lunges!.unilateral).toBe(true)
    expect(session.blocks[4]!.kind).toBe('superset')
    expect(session.blocks.at(-2)!.exercises.map((exercise) => exercise.sets.length)).toEqual([4, 4])
  })
})
