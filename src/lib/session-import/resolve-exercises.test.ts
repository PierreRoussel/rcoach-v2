import { describe, expect, it } from 'vitest'

import type { Exercise } from '@/lib/graphql/operations'
import { EN_EXERCISE_ALIASES } from '@/lib/session-import/exercise-name-aliases'
import { buildExerciseMergeMap } from '@/lib/workout/exercise-merge-map'
import {
  CONFIRM_SCORE,
  equipmentForChoice,
  expandAbbreviation,
  inferTrackingMode,
  jaroWinkler,
  lookupDictionaryTarget,
  matchKey,
  normalizeImportName,
  placeholderExerciseInput,
  resolveImportedExercise,
  scoreExercise,
  singularizeToken,
  sortedMatchKey,
  type ImportAlias,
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

/** Extrait réaliste du catalogue public (noms réels, équipements fusionnés). */
const hevyCatalog = [
  exercise('bench', 'Bench Press (Barbell)', 'Développé couché', 'barbell', ['barbell', 'dumbbell', 'machine']),
  exercise('squat', 'Squat', 'Squat', 'barbell', ['barbell', 'dumbbell', 'machine']),
  exercise('legpress', 'Leg Press', 'Presse à cuisses', 'machine'),
  exercise('legcurl-lying', 'Leg Curls (laying)', 'Leg curl', 'machine'),
  exercise('legcurl-seated', 'Leg Curls (sitting)', 'Leg curl assis', 'machine'),
  exercise('dip', 'Dip', 'Dips', 'bodyweight'),
  exercise('pullup', 'Pull Up', 'Traction', 'bodyweight'),
  exercise('hammer', 'Hammer Curl (Dumbbell)', 'Curl marteau (Haltères)', 'dumbbell'),
  exercise('lateral-db', 'Lateral Raise (Dumbbell)', 'Élévations latérales (Haltères)', 'dumbbell'),
  exercise('lateral-cable', 'Cable Lateral Raise', 'Élévation latérale à la poulie', 'cable'),
  exercise('crunch-cable', 'Cable Crunch', 'Crunch à la poulie', 'cable'),
  exercise('crunch', 'Abdominal Crunch', 'Crunch abdominal', 'bodyweight'),
  exercise('rameur', 'Rowing (Machine)', 'Rameur', 'machine'),
  exercise('row-db', 'Bent Over Dumbbell Rows', 'Rowing avec haltères buste penché', 'dumbbell'),
  exercise('seated-row', 'Seated Cable Row', 'Rowing assis à la poulie', 'cable'),
]

describe('correspondance Hevy / Strong', () => {
  const resolve = (raw: string, items = hevyCatalog) => resolveImportedExercise(read(raw), items)

  it('normalise accents, casse, ponctuation, pluriels et mots soudés', () => {
    expect(matchKey('Pull-Ups')).toBe('pull up')
    expect(matchKey('PULLUPS')).toBe('pull up')
    expect(matchKey('Bicep Curls (Barbell)')).toBe('biceps curl')
    expect(matchKey('Élévations latérales (Haltères)')).toBe('elevation laterale')
    expect(matchKey('Pull Up (Weighted)')).toBe('pull up')
    expect(sortedMatchKey('Curl Hammer')).toBe(sortedMatchKey('Hammer Curl'))
    expect(singularizeToken('crunches')).toBe('crunch')
    expect(singularizeToken('biceps')).toBe('biceps')
    expect(singularizeToken('press')).toBe('press')
  })

  it('reporte l’équipement entre parenthèses sur la ligne', () => {
    const result = resolve('Bench Press (Dumbbell)')
    expect(result).toMatchObject({ status: 'sure' })
    expect(result.exercise?.id).toBe('bench')
    expect(result.equipment).toBe('dumbbell')
  })

  it('ignore l’ordre des mots et les pluriels', () => {
    expect(resolve('Curl Hammer (Dumbbell)').exercise?.id).toBe('hammer')
    expect(resolve('Pull-Ups').exercise?.id).toBe('pullup')
    expect(resolve('Pull Up (Weighted)').exercise?.id).toBe('pullup')
  })

  it('traduit les noms anglais courants via le dictionnaire', () => {
    expect(resolve('Chest Dip')).toMatchObject({ status: 'sure', via: 'dictionary' })
    expect(resolve('Chest Dip').exercise?.id).toBe('dip')
    expect(resolve('Lying Leg Curl (Machine)').exercise?.id).toBe('legcurl-lying')
    expect(resolve('Seated Leg Curl (Machine)').exercise?.id).toBe('legcurl-seated')
    expect(resolve('Seated Cable Row - V Grip (Cable)').exercise?.id).toBe('seated-row')
  })

  it('préfère la variante qui prend l’équipement lu', () => {
    expect(resolve('Lateral Raise (Cable)').exercise?.id).toBe('lateral-cable')
    expect(resolve('Lateral Raise (Dumbbell)').exercise?.id).toBe('lateral-db')
  })

  it('préfère un nom sans équipement à une variante équipée', () => {
    expect(resolve('Crunch').exercise?.id).toBe('crunch')
    expect(resolve('Cable Crunch').exercise?.id).toBe('crunch-cable')
  })

  it('une entrée du dictionnaire qui écrit un équipement ne répond qu’au nom complet', () => {
    expect(lookupDictionaryTarget('Rowing Machine')).toBe('Indoor Rower')
    expect(lookupDictionaryTarget('Rowing')).toBeNull()
    expect(resolve('Rowing Machine').exercise?.id).toBe('rameur')
    expect(resolve('Dumbbell Row').exercise?.id).toBe('row-db')
  })

  it('ne confond pas deux mouvements proches à l’écrit', () => {
    const onlyPress = [exercise('legpress', 'Leg Press', 'Presse à cuisses', 'machine')]
    const curl = resolve('Leg Curl', onlyPress)
    expect(curl.status).toBe('unknown')
    expect(curl.exercise).toBeNull()
    expect(scoreExercise('Leg Curl', onlyPress[0]!)).toBeLessThan(CONFIRM_SCORE)

    const onlyCurl = [exercise('legcurl', 'Leg Curl', 'Leg curl', 'machine')]
    expect(resolve('Leg Press', onlyCurl).status).toBe('unknown')
    expect(resolve('Leg Curl', hevyCatalog).exercise?.id).not.toBe('legpress')
  })

  it('un nom court du catalogue ne capte pas un nom long inconnu (biais de préfixe)', () => {
    const shortNames = [exercise('smith', 'Smith Press (Machine)', 'Développé à la Smith machine', 'machine')]
    expect(scoreExercise('Zzkx Wombat Press', shortNames[0]!)).toBeLessThan(CONFIRM_SCORE)
    expect(resolve('Zzkx Wombat Press', shortNames).status).toBe('unknown')
  })

  it('demande confirmation sous le seuil « sûr » et propose 3 suggestions au plus', () => {
    // Deux variantes aussi proches l'une que l'autre : pas d'écart suffisant pour trancher.
    const result = resolve('Laterl Raise')
    expect(result.status).toBe('confirm')
    expect(result.candidates.map((candidate) => candidate.exercise.id)).toEqual(
      expect.arrayContaining(['lateral-db', 'lateral-cable']),
    )
    expect(result.candidates.length).toBeLessThanOrEqual(3)
  })

  it('équipement d’un choix manuel et exercice perso créé depuis un nom lu', () => {
    const bench = hevyCatalog[0]!
    expect(equipmentForChoice(bench, 'Bench Press (Dumbbell)')).toBe('dumbbell')
    expect(equipmentForChoice(bench, 'Bench Press (Kettlebell)')).toBe('barbell')
    expect(placeholderExerciseInput('Zercher Squat (Barbell)')).toEqual({
      name: 'Zercher Squat',
      muscle_group: 'other',
      equipment: 'barbell',
      is_public: false,
    })
  })
})

describe('alias vers une fiche fusionnée', () => {
  const survivor = exercise('curl', 'Bicep Curl', 'Curl biceps', 'dumbbell', ['barbell', 'dumbbell', 'cable'])
  const mergeMap = buildExerciseMergeMap([{ old_id: 'cable-curls', new_id: 'curl', old_equipment: 'cable' }])
  const alias: ImportAlias = { alias_normalized: 'curl special', exercise_id: 'cable-curls', equipment: null }

  it('suit la fusion et garde l’équipement de l’ancienne fiche', () => {
    const result = resolveImportedExercise(
      { raw_name: 'Curl spécial', normalized_name_en: '', equipment_hint: null },
      [survivor],
      [alias],
      mergeMap,
    )
    expect(result.via).toBe('alias')
    expect(result.exercise?.id).toBe('curl')
    expect(result.equipment).toBe('cable')
  })

  it('un équipement fixé par l’alias reste prioritaire', () => {
    const result = resolveImportedExercise(
      { raw_name: 'Curl spécial', normalized_name_en: '', equipment_hint: null },
      [survivor],
      [{ ...alias, equipment: 'barbell' }],
      mergeMap,
    )
    expect(result.equipment).toBe('barbell')
  })
})

describe('dictionnaire EN', () => {
  it('n’a ni cible vide ni clé ambiguë', () => {
    const seen = new Map<string, string | readonly string[]>()
    for (const [source, target] of Object.entries(EN_EXERCISE_ALIASES)) {
      const targets = typeof target === 'string' ? [target] : target
      expect(targets.length).toBeGreaterThan(0)
      for (const name of targets) expect(name.trim()).not.toBe('')
      const key = normalizeImportName(source)
      expect(seen.has(key), `clé en double : ${source}`).toBe(false)
      seen.set(key, target)
    }
    expect(seen.size).toBeGreaterThanOrEqual(60)
  })

  it('ne capture pas de nom français courant', () => {
    for (const name of ['Rowing', 'Tirage', 'Développé', 'Fentes', 'Curl biceps haltères']) {
      const target = lookupDictionaryTarget(name)
      expect(target === null || target === 'Bicep Curl (Dumbbell)', name).toBe(true)
    }
  })
})
