import { describe, expect, it } from 'vitest'

import { cleanImportText, parseSessionText } from '@/lib/session-import/parse-text'

describe('parseSessionText', () => {
  it('lit une séance WhatsApp typique', () => {
    const session = parseSessionText(`Push A
Repos 90 s entre séries
- Développé couché 4x8 @80kg RPE 8
- DC haltères incliné 3x8-12 tempo 3-1-1-0
- Élévations latérales 12/10/8 (coudes fléchis)
Hello les gars 💪`)

    expect(session.title).toBe('Push A')
    expect(session.global_rest_seconds).toBe(90)
    expect(session.blocks).toHaveLength(3)

    const bench = session.blocks[0]!.exercises[0]!
    expect(bench.raw_name).toBe('Développé couché')
    expect(bench.sets).toHaveLength(4)
    expect(bench.sets[0]).toMatchObject({ reps: 8, weight_kg: 80, target_rpe: 8 })

    const incline = session.blocks[1]!.exercises[0]!
    expect(incline.sets[0]).toMatchObject({ reps: 8, reps_max: 12, tempo: '3110' })

    const raises = session.blocks[2]!.exercises[0]!
    expect(raises.sets.map((set) => set.reps)).toEqual([12, 10, 8])
    expect(raises.notes).toBe('coudes fléchis')

    expect(session.unparsed_lines).toEqual(['Hello les gars'])
  })

  it('regroupe les supersets A1/A2 et « + »', () => {
    const session = parseSessionText(`A1 Tractions 3xAMRAP
A2 Pompes 3x15
Curl 3x12 + Extension triceps 3x12`)
    expect(session.blocks).toHaveLength(2)
    expect(session.blocks[0]!.kind).toBe('superset')
    expect(session.blocks[0]!.exercises).toHaveLength(2)
    expect(session.blocks[0]!.exercises[0]!.sets[0]).toMatchObject({ is_amrap: true, set_type: 'failure' })
    expect(session.blocks[1]!.kind).toBe('superset')
  })

  it('lit le cardio, les lb et les séries d’échauffement', () => {
    const session = parseSessionText(`20 min vélo zone 2
500 m rameur
Échauffement: Squat 2x10 @40kg
Squat 3x5 @225lb`)
    const [bike, row, warmup, squat] = session.blocks.map((block) => block.exercises[0]!)
    expect(bike!.sets[0]).toMatchObject({ duration_seconds: 1200 })
    expect(bike!.notes).toBe('zone 2')
    expect(row!.sets[0]).toMatchObject({ distance_m: 500 })
    expect(warmup!.sets[0]!.set_type).toBe('warmup')
    expect(squat!.sets[0]).toMatchObject({ weight_kg: 102, weight_unit_source: 'lb' })
  })

  it('détecte un EMOM et l’unilatéral', () => {
    const session = parseSessionText(`EMOM 12 min
Fentes 3x10 par jambe`)
    expect(session.session_mode).toBe('emom')
    expect(session.emom_total_minutes).toBe(12)
    expect(session.blocks[0]!.exercises[0]!.unilateral).toBe(true)
    expect(session.blocks[0]!.exercises[0]!.notes).toBe('par côté')
  })

  it('nettoie espaces insécables et emojis', () => {
    expect(cleanImportText('Squat 4x8 🔥')).toBe('Squat 4x8')
  })
})

describe('circuits « xN » + « N boucles »', () => {
  it('applique les boucles aux exercices sans nombre de séries, en superset', () => {
    const session = parseSessionText(`Circuit
pompes x10
traction x5
4 boucles`)
    expect(session.unparsed_lines).toEqual([])
    expect(session.blocks).toHaveLength(1)
    const [block] = session.blocks
    expect(block!.kind).toBe('superset')
    expect(block!.exercises.map((exercise) => exercise.raw_name)).toEqual(['pompes', 'traction'])
    expect(block!.exercises[0]!.sets).toHaveLength(4)
    expect(block!.exercises[0]!.sets.every((set) => set.reps === 10)).toBe(true)
    expect(block!.exercises[1]!.sets.map((set) => set.reps)).toEqual([5, 5, 5, 5])
  })

  it('accepte la ligne de boucles avant, « 10 pompes » et les secondes', () => {
    const session = parseSessionText(`3 tours
10 pompes
gainage x30s
Squat 4x8`)
    const [circuit, squat] = session.blocks
    expect(circuit!.exercises[0]!.sets).toHaveLength(3)
    expect(circuit!.exercises[1]!.sets[0]).toMatchObject({ duration_seconds: 30, reps: null })
    expect(squat!.exercises[0]!.sets).toHaveLength(4)
  })

  it('garde 1 série sans ligne de boucles', () => {
    const session = parseSessionText('Pompes x20')
    expect(session.blocks[0]!.kind).toBe('single')
    expect(session.blocks[0]!.exercises[0]!.sets).toHaveLength(1)
  })
})
