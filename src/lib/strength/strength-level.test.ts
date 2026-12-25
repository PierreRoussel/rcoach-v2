import { describe, expect, it } from 'vitest'

import {
  collectStrengthSets,
  computeStrengthLevels,
  levelThresholds,
  nearestWeighIn,
  rateStrength,
  referenceRow,
  strengthRankingLabel,
  type StrengthLine,
} from '@/lib/strength/strength-level'
import { STRENGTH_REFERENCES, type StrengthSex, type StrengthTable } from '@/lib/strength/strength-reference'
import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'

const NOW = new Date('2026-12-22T12:00:00Z')
const RECENT = '2026-12-12T18:00:00Z'

type LineOptions = {
  name?: string
  isPublic?: boolean
  forkedFrom?: string
  equipment?: string | null
  catalogEquipment?: string | null
  date?: string
  setType?: string
}

let nextId = 0
function line(weightKg: number, reps: number, options: LineOptions = {}): StrengthLine {
  nextId += 1
  return {
    id: `line-${nextId}`,
    equipment: options.equipment === undefined ? 'barbell' : options.equipment,
    workout: { id: `workout-${nextId}`, started_at: options.date ?? RECENT },
    exercise: {
      id: 'exercise',
      name: options.name ?? 'Bench Press',
      equipment: options.catalogEquipment === undefined ? 'barbell' : options.catalogEquipment,
      is_public: options.isPublic ?? true,
      forked_from: options.forkedFrom ? { name: options.forkedFrom, is_public: true } : null,
    },
    sets: [{ id: `set-${nextId}`, weight_kg: weightKg, reps, set_type: options.setType ?? 'normal' }],
  }
}

function levels(lines: StrengthLine[], overrides: Partial<Parameters<typeof computeStrengthLevels>[0]> = {}) {
  return computeStrengthLevels({
    lines,
    weighIns: [{ weight_kg: 80, logged_at: RECENT }],
    sex: 'male',
    age: null,
    now: NOW,
    ...overrides,
  })
}

describe('valeurs de référence (SPEC-ATH-023)', () => {
  it.each([
    ['bench', 'male', 80, 80, 5, 93.3, 'Intermédiaire', 99, 7],
    ['bench', 'female', 60, 40, 5, 46.7, 'Intermédiaire', 49.5, 13],
    ['squat', 'male', 82.5, 120, 5, 140, 'Intermédiaire', 156, null],
    ['squat', 'female', 62, 70, 8, 88.7, 'Intermédiaire', 91.5, 14],
    ['deadlift', 'male', 90, 180, 3, 198, 'Avancé', 235, 14],
    ['bench', 'male', 50, 60, 1, 60, 'Intermédiaire', 69, 9],
    ['bench', 'male', 160, 140, 1, 140, 'Avancé', 162, 27],
    ['squat', 'female', 40, 90, 1, 90, 'Expert', 110, 60],
    ['bench', 'male', 80, 154, 1, 154, 'Élite', null, 90],
    ['total', 'male', 80, 400, 1, 400, 'Intermédiaire', 427.5, null],
    ['total', 'female', 60, 250, 1, 250, 'Avancé', 307.5, 15],
  ] as const)('%s %s %s kg : %s × %s', (table, sex, bodyweight, weight, reps, oneRm, label, next, percentile) => {
    expect(estimateOneRepMax(weight, reps)).toBe(oneRm)
    const rating = rateStrength(table, sex, bodyweight, oneRm)
    expect(rating.label).toBe(label)
    expect(rating.next?.kg ?? null).toBe(next)
    expect(rating.percentile).toBe(percentile)
  })

  it('donne les seuils publiés dans la spec', () => {
    expect(levelThresholds(referenceRow('bench', 'male', 80))).toEqual([0, 49.5, 74.5, 99, 123.5, 154])
    expect(levelThresholds(referenceRow('bench', 'female', 60))).toEqual([0, 25, 37, 49.5, 61.5, 84])
  })
})

describe('propriétés des seuils, de 35 à 250 kg', () => {
  const tables: StrengthTable[] = ['squat', 'bench', 'deadlift', 'total']
  const cases = (['male', 'female'] as StrengthSex[]).flatMap((sex) =>
    tables.map((table) => [sex, table] as const),
  )

  it.each(cases)('%s %s : croissants avec le niveau et avec le poids', (sex, table) => {
    const problems: string[] = []
    let previous: number[] | null = null
    for (let bodyweight = 35; bodyweight <= 250; bodyweight += 0.5) {
      const thresholds = levelThresholds(referenceRow(table, sex, bodyweight))
      thresholds.forEach((threshold, index) => {
        if (index > 0 && threshold <= thresholds[index - 1]!) problems.push(`niveau ${bodyweight}`)
        if (previous && threshold < previous[index]!) problems.push(`poids ${bodyweight}`)
        if (rateStrength(table, sex, bodyweight, threshold).levelIndex !== index) {
          problems.push(`seuil ${bodyweight}`)
        }
      })
      previous = thresholds
    }
    expect(problems).toEqual([])
  })

  it.each(cases)('%s %s : le niveau et le percentile ne baissent pas quand la charge monte', (sex, table) => {
    const problems: string[] = []
    const { maxScore } = STRENGTH_REFERENCES[sex][table]
    for (const bodyweight of [35, 45, 62.5, 80, 101, 140, 250]) {
      let level = 0
      let percentile = 0
      for (let kg = 0; kg <= maxScore * bodyweight ** (2 / 3); kg += 0.5) {
        const rating = rateStrength(table, sex, bodyweight, kg)
        if (rating.levelIndex < level || (rating.percentile ?? 0) < percentile) problems.push(`${bodyweight}/${kg}`)
        level = rating.levelIndex
        percentile = rating.percentile ?? 0
      }
    }
    expect(problems).toEqual([])
  })
})

describe('classement', () => {
  it('ne classe pas sous le percentile 25 et parle toujours de compétiteurs', () => {
    expect(strengthRankingLabel(null)).toBeNull()
    expect(strengthRankingLabel(24)).toBeNull()
    expect(strengthRankingLabel(27)).toBe('Plus fort que 27\u00a0% des compétiteurs')
    expect(strengthRankingLabel(90)).toBe('Top 10\u00a0% des compétiteurs')
    expect(strengthRankingLabel(rateStrength('bench', 'male', 80, 260).percentile)).toBe(
      'Top 5\u00a0% des compétiteurs',
    )
  })
})

describe('séries prises en compte', () => {
  const count = (...lines: StrengthLine[]) => collectStrengthSets(lines, NOW).length

  it.each([
    ['11 répétitions', line(60, 11)],
    ['échauffement', line(60, 5, { setType: 'warmup' })],
    ['série dégressive', line(60, 5, { setType: 'drop' })],
    ['haltères', line(30, 5, { equipment: 'dumbbell' })],
    ['équipement nul, catalogue haltères', line(30, 5, { equipment: null, catalogEquipment: 'dumbbell' })],
    ['exercice personnel homonyme', line(60, 5, { isPublic: false })],
    ['Front Squat', line(60, 5, { name: 'Front Squat' })],
    ['plus de 12 mois', line(60, 5, { date: '2025-12-20T18:00:00Z' })],
    ['charge nulle', line(0, 5)],
  ])('écarte : %s', (_label, excluded) => {
    expect(count(excluded)).toBe(0)
  })

  it.each([
    ['10 répétitions', line(60, 10)],
    ['à l’échec', line(60, 5, { setType: 'failure' })],
    ['équipement nul, catalogue barre', line(60, 5, { equipment: null })],
    ['copie modifiée', line(60, 5, { name: 'Mon DC', isPublic: false, forkedFrom: 'Bench Press' })],
    ['moins de 12 mois', line(60, 5, { date: '2025-12-23T18:00:00Z' })],
  ])('garde : %s', (_label, kept) => {
    expect(count(kept)).toBe(1)
  })

  it('supporte une ligne sans série ou sans exercice', () => {
    expect(count({ ...line(60, 5), sets: [] }, { ...line(60, 5), exercise: null })).toBe(0)
  })

  it('ignore et signale une charge au-dessus du plafond (267 kg à 80 kg)', () => {
    const result = levels([line(300, 1), line(80, 5)])
    expect(result.lifts.bench?.oneRmKg).toBe(93.3)
    expect(result.ignored.map((set) => set.weightKg)).toEqual([300])
    expect(levels([line(266.5, 1)]).ignored).toHaveLength(0)
    expect(levels([line(268, 1)]).ignored).toHaveLength(1)
  })
})

describe('meilleure série et total', () => {
  it('compare au poids de corps de la date de chaque série', () => {
    const result = levels(
      [line(100, 1, { date: '2026-02-01T10:00:00Z' }), line(102, 1, { date: '2026-12-01T10:00:00Z' })],
      {
        weighIns: [
          { weight_kg: 65, logged_at: '2026-02-01T08:00:00Z' },
          { weight_kg: 90, logged_at: '2026-12-01T08:00:00Z' },
        ],
      },
    )
    expect(result.lifts.bench?.weightKg).toBe(100)
    expect(result.bodyweightsKg).toEqual([65])
  })

  it('à égalité, garde la plus récente', () => {
    const older = line(100, 1, { date: '2026-11-01T10:00:00Z' })
    const newer = line(100, 1, { date: '2026-12-01T10:00:00Z' })
    expect(levels([newer, older]).lifts.bench?.workoutId).toBe(newer.workout.id)
    expect(levels([older, newer]).lifts.bench?.workoutId).toBe(newer.workout.id)
  })

  it('n’affiche le total qu’avec les trois mouvements', () => {
    const squat = line(150, 1, { name: 'Full Squat' })
    const deadlift = line(150, 1, { name: 'Sumo Deadlift' })
    expect(levels([squat, deadlift]).total).toBeNull()
    const total = levels([squat, deadlift, line(100, 1)]).total
    expect(total?.oneRmKg).toBe(400)
    expect(total?.rating?.label).toBe('Intermédiaire')
  })

  it('change de niveau selon le sexe et le poids, à charge égale', () => {
    const sets = [line(80, 5)]
    expect(levels(sets).lifts.bench?.rating?.label).toBe('Intermédiaire')
    expect(levels(sets, { sex: 'female' }).lifts.bench?.rating?.label).toBe('Expert')
    expect(
      levels(sets, { weighIns: [{ weight_kg: 60, logged_at: RECENT }] }).lifts.bench?.rating?.label,
    ).toBe('Avancé')
  })
})

describe('poids de corps', () => {
  const entries = [
    { weight_kg: 78, logged_at: '2026-10-01T08:00:00Z' },
    { weight_kg: 80, logged_at: '2026-11-28T08:00:00Z' },
    { weight_kg: 82, logged_at: '2026-12-10T08:00:00Z' },
  ]

  it('prend la pesée la plus proche, quel que soit l’ordre de la liste', () => {
    expect(nearestWeighIn(entries, '2026-12-01T10:00:00Z')?.bodyweightKg).toBe(80)
    expect(nearestWeighIn([...entries].reverse(), '2026-12-01T10:00:00Z')?.bodyweightKg).toBe(80)
    expect(nearestWeighIn(entries, '2026-12-08T10:00:00Z')?.bodyweightKg).toBe(82)
    expect(nearestWeighIn([], '2026-12-08T10:00:00Z')).toBeNull()
  })

  it('signale une pesée à plus de 90 jours de la série', () => {
    const old = '2026-03-03T08:00:00Z'
    expect(levels([line(80, 5)], { weighIns: [{ weight_kg: 80, logged_at: old }] }).staleWeighInDate).toBe(old)
    expect(levels([line(80, 5)]).staleWeighInDate).toBeNull()
  })

  it('sans pesée ou sans sexe : 1RM seul, sans niveau', () => {
    const noWeight = levels([line(80, 5)], { weighIns: [] })
    expect(noWeight.missing).toEqual({ sex: false, weight: true })
    expect(noWeight.lifts.bench?.oneRmKg).toBe(93.3)
    expect(noWeight.lifts.bench?.rating).toBeNull()
    const noSex = levels([line(80, 5)], { sex: null })
    expect(noSex.missing).toEqual({ sex: true, weight: false })
    expect(noSex.lifts.bench?.rating).toBeNull()
  })
})

describe('âge', () => {
  it.each([
    [17, true, false],
    [18, false, false],
    [39, false, false],
    [40, false, true],
    [null, false, false],
  ])('%s ans', (age, isMinor, isAboveReferenceAge) => {
    const result = levels([line(80, 5)], { age })
    expect(result.isMinor).toBe(isMinor)
    expect(result.isAboveReferenceAge).toBe(isAboveReferenceAge)
    expect(result.lifts.bench?.rating == null).toBe(isMinor)
  })
})
