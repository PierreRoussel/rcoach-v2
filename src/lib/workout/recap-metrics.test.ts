import { describe, expect, it } from 'vitest'

import {
  averageEffortLastFourWeeks,
  averageRestSeconds,
  buildRecapModel,
  buildSetTimeline,
  calibrateK,
  effortScoreFromPerMinute,
  cumulativeTonnageByMinute,
  edwardsTrimp,
  formatClock,
  formatKg,
  formatMinSec,
  formatPerformance,
  formatScore,
  formatSignedPct,
  formatTonnes,
  goldOpacity,
  hasWearData,
  heartRatePerMinute,
  levelLabel,
  maxHeartRateFromAge,
  resolveMaxHeartRate,
  monthlyMaxSteps,
  scoreOn21,
  setIntensity,
  timeUnderLoadSeconds,
  workRestCells,
  zoneMinutesFromPerMinute,
  zoneOf,
  type RecapHistoryWorkout,
  type RecapWorkoutInput,
} from '@/lib/workout/recap-metrics'
import { buildFeedPostSnapshot, parseFeedPostSnapshot } from '@/lib/social/feed-post'
import { buildPreviewRecapModel } from '@/lib/workout/recap-preview-fixture'

const START = '2026-12-15T17:00:00.000Z'
const at = (seconds: number) => new Date(new Date(START).getTime() + seconds * 1000).toISOString()

function workout(overrides: Partial<RecapWorkoutInput> = {}): RecapWorkoutInput {
  return {
    id: 'w1',
    title: 'Jambes',
    startedAt: START,
    endedAt: at(20 * 60),
    exercises: [
      {
        key: 'squat',
        exerciseId: 'squat',
        name: 'Squat',
        sets: [
          { weightKg: 100, reps: 5, completedAt: at(120) },
          { weightKg: 100, reps: 5, completedAt: at(300) },
        ],
      },
      {
        key: 'press',
        exerciseId: 'press',
        name: 'Presse',
        sets: [{ weightKg: 50, reps: 10, completedAt: at(600) }],
      },
    ],
    ...overrides,
  }
}

describe('intensité', () => {
  it('borne poids / 1RM entre 0,3 et 1', () => {
    expect(setIntensity({ weightKg: 80, reps: 5 }, 100)).toBe(0.8)
    expect(setIntensity({ weightKg: 10, reps: 5 }, 100)).toBe(0.3)
    expect(setIntensity({ weightKg: 150, reps: 1 }, 100)).toBe(1)
  })

  it('fixe 60 % au poids du corps', () => {
    expect(setIntensity({ weightKg: null, reps: 10 }, 100)).toBe(0.6)
    expect(setIntensity({ weightKg: 20, reps: 10 }, undefined)).toBe(0.6)
  })

  it('opacité de l’or entre 0,28 et 1', () => {
    expect(goldOpacity(0.3)).toBe(0.28)
    expect(goldOpacity(1)).toBe(1)
  })
})

describe('chronologie des séries', () => {
  it('utilise completed_at et 3 s par répétition', () => {
    const timeline = buildSetTimeline(workout())
    expect(timeline.hasTimestamps).toBe(true)
    expect(timeline.sets[0]).toMatchObject({ t0: 105, t1: 120, tonnage: 500 })
    expect(timeUnderLoadSeconds(timeline)).toBe(15 + 15 + 30)
  })

  it('repos moyen = écart entre séries du même exercice', () => {
    const timeline = buildSetTimeline(workout())
    // squat : fin 120 → début série 2 à 285 → 165 s
    expect(averageRestSeconds(timeline)).toBe(165)
  })

  it('repli : séries réparties régulièrement sans completed_at', () => {
    const legacy = workout({
      exercises: workout().exercises.map((exercise) => ({
        ...exercise,
        sets: exercise.sets.map((set) => ({ ...set, completedAt: null })),
      })),
    })
    const timeline = buildSetTimeline(legacy)
    expect(timeline.hasTimestamps).toBe(false)
    expect(timeline.sets).toHaveLength(3)
    const starts = timeline.sets.map((set) => set.t0)
    expect(starts[0]).toBeLessThan(starts[1])
    expect(starts[1]).toBeLessThan(starts[2])
  })

  it('tonnage cumulé par minute jusqu’au total', () => {
    const points = cumulativeTonnageByMinute(buildSetTimeline(workout()))
    expect(points).toHaveLength(20)
    expect(points.at(-1)?.cumulative).toBeCloseTo(1500)
    expect(points[0].hasWork).toBe(false)
    expect(points[1].hasWork).toBe(true)
  })

  it('grille 30 s : une case par demi-minute', () => {
    const cells = workRestCells(buildSetTimeline(workout()))
    expect(cells).toHaveLength(40)
    expect(cells[3].hasWork).toBe(true)
    expect(cells[0].hasWork).toBe(false)
  })
})

describe('Charge et Effort sur 21', () => {
  it('séance médiane = 10,5', () => {
    const k = calibrateK([10, 20, 30, 40, 50], 1)
    expect(scoreOn21(30, k)).toBe(10.5)
  })

  it('k par défaut avec moins de 5 séances', () => {
    expect(calibrateK([10, 20], 42)).toBe(42)
  })

  it('TRIMP d’Edwards', () => {
    expect(edwardsTrimp([5, 25, 17, 9, 1])).toBe(5 + 50 + 51 + 36 + 5)
  })

  it('libellés de niveau', () => {
    expect(levelLabel('load', 3)).toBe('Charge légère')
    expect(levelLabel('load', 10)).toBe('Charge modérée')
    expect(levelLabel('load', 13.6)).toBe('Charge élevée')
    expect(levelLabel('effort', 14.2)).toBe('Effort élevé')
  })
})

describe('fréquence cardiaque', () => {
  it('zones selon % de la FC max', () => {
    expect(zoneOf(100, 190)).toBe(0)
    expect(zoneOf(120, 190)).toBe(1)
    expect(zoneOf(140, 190)).toBe(2)
    expect(zoneOf(160, 190)).toBe(3)
    expect(zoneOf(175, 190)).toBe(4)
  })

  it('FC max par défaut ou 220 − âge', () => {
    expect(maxHeartRateFromAge(null)).toBe(190)
    expect(maxHeartRateFromAge(40)).toBe(180)
  })

  it('moyenne par minute, minutes vides comblées', () => {
    const perMinute = heartRatePerMinute(
      [
        { t: 10, bpm: 100 },
        { t: 30, bpm: 110 },
        { t: 150, bpm: 150 },
      ],
      180,
    )
    expect(perMinute).toEqual([105, 105, 150])
    expect(zoneMinutesFromPerMinute(perMinute, 190)).toEqual([2, 0, 1, 0, 0])
  })

  it('montre seulement à partir de 10 échantillons', () => {
    expect(hasWearData(null)).toBe(false)
    expect(
      hasWearData({ avgBpm: 120, maxBpm: 150, samples: [{ t: 0, bpm: 120 }] }),
    ).toBe(false)
    expect(
      hasWearData({
        avgBpm: 120,
        maxBpm: 150,
        samples: Array.from({ length: 10 }, (_, t) => ({ t: t * 10, bpm: 120 })),
      }),
    ).toBe(true)
  })
})

describe('historique', () => {
  const history: RecapHistoryWorkout[] = [
    {
      id: 'h1',
      title: 'Jambes',
      startedAt: '2026-12-08T17:00:00.000Z',
      endedAt: '2026-12-08T17:20:00.000Z',
      exercises: [
        {
          key: 'squat',
          exerciseId: 'squat',
          name: 'Squat',
          sets: [{ weightKg: 90, reps: 5 }, { weightKg: 90, reps: 5 }],
        },
      ],
    },
  ]

  it('variation de tonnage, progression et escalier', () => {
    const model = buildRecapModel({
      workout: workout(),
      history,
      records: [{ exerciseId: 'squat', weightKg: 100, reps: 5 }],
      bodyIntensities: { legs: 1, glutes: 0.5 },
      kcal: 200,
    })
    expect(model.tonnageKg).toBe(1500)
    expect(model.tonnageChange?.pct).toBe(67)
    expect(model.tonnageHistory).toEqual([900, 1500])
    expect(model.progressions).toEqual([{ key: 'squat', name: 'Squat', changePct: 11 }])
    expect(model.bestRecord).toMatchObject({ weightKg: 100, delta: 10 })
    expect(model.recordSteps.at(-1)).toBe(100)
    expect(model.hasWear).toBe(false)
    expect(model.heart).toBeNull()
    expect(model.muscles[0]).toEqual({ key: 'legs', label: 'Jambes', pct: 100 })
  })

  it('escalier du max mensuel, jamais décroissant', () => {
    const steps = monthlyMaxSteps('squat', workout(), history)
    expect(steps).toHaveLength(7)
    expect(steps.every((value, index) => index === 0 || value >= steps[index - 1])).toBe(true)
  })

  it('sans historique : pas de variation ni de progression', () => {
    const model = buildRecapModel({
      workout: workout(),
      history: [],
      records: [],
      bodyIntensities: {},
      kcal: 0,
    })
    expect(model.tonnageChange).toBeNull()
    expect(model.tonnageHistory).toEqual([1500])
    expect(model.progressions).toEqual([])
    expect(model.bestSet).toMatchObject({ name: 'Squat', weightKg: 100 })
  })

  it('poids du corps : densité en séries/min', () => {
    const model = buildRecapModel({
      workout: workout({
        exercises: [
          {
            key: 'pullup',
            exerciseId: 'pullup',
            name: 'Tractions',
            sets: [{ weightKg: null, reps: 8, completedAt: at(60) }],
          },
        ],
      }),
      history: [],
      records: [],
      bodyIntensities: {},
      kcal: 0,
    })
    expect(model.density.unit).toBe('séries/min')
    expect(model.tonnageKg).toBe(0)
  })
})

describe('Effort : moyenne sur 4 semaines', () => {
  const current = { id: 'cur', startedAt: '2026-12-15T10:00:00.000Z' }
  const daysBefore = (days: number) =>
    new Date(new Date(current.startedAt).getTime() - days * 86_400_000).toISOString()
  const flat = (bpm: number, minutes = 40) => Array.from({ length: minutes }, () => bpm)

  it('moyenne les scores calculés avec la fonction de la séance courante', () => {
    const a = flat(150)
    const b = flat(170)
    const avg = averageEffortLastFourWeeks(
      [
        { workoutId: 'a', startedAt: daysBefore(3), perMinute: a },
        { workoutId: 'b', startedAt: daysBefore(20), perMinute: b },
      ],
      current,
      190,
    )
    expect(avg).toBeCloseTo((effortScoreFromPerMinute(a, 190) + effortScoreFromPerMinute(b, 190)) / 2)
  })

  it('utilise la FC max figée à la séance quand elle existe (P1-08)', () => {
    const a = flat(160)
    const entries = [{ workoutId: 'a', startedAt: daysBefore(3), perMinute: a, maxHeartRate: 200 }]
    const before = averageEffortLastFourWeeks(entries, current, 180)
    const after = averageEffortLastFourWeeks(entries, current, 170)
    expect(before).toBeCloseTo(effortScoreFromPerMinute(a, 200))
    expect(after).toBe(before)
  })

  it('exclut séance courante, > 4 semaines, futures et FC insuffisante', () => {
    expect(
      averageEffortLastFourWeeks(
        [
          { workoutId: 'cur', startedAt: daysBefore(1), perMinute: flat(150) },
          { workoutId: 'old', startedAt: daysBefore(29), perMinute: flat(150) },
          { workoutId: 'next', startedAt: daysBefore(-1), perMinute: flat(150) },
          { workoutId: 'short', startedAt: daysBefore(2), perMinute: flat(150, 5) },
        ],
        current,
        190,
      ),
    ).toBeNull()
  })

  it('renseigne deltaVsAverage de l’Effort (masqué sans historique)', () => {
    const withHistory = buildPreviewRecapModel(true)
    expect(withHistory.effort?.deltaVsAverage).not.toBeNull()
    expect(withHistory.effort?.deltaVsAverage).toBeGreaterThan(0)
  })
})

describe('aperçu des maquettes', () => {
  it('avec montre : tuiles cardio et Effort', () => {
    const model = buildPreviewRecapModel(true)
    expect(model.hasWear).toBe(true)
    expect(model.effort).not.toBeNull()
    expect(model.heart?.perMinute).toHaveLength(59)
    expect(model.tonnageKg).toBe(8420)
    expect(model.setsCount).toBe(22)
    expect(model.repsCount).toBe(181)
    expect(model.records).toHaveLength(2)
    expect(model.bestRecord).toMatchObject({ name: 'Squat', weightKg: 135, delta: 5 })
  })

  it('sans montre : aucune donnée FC', () => {
    const model = buildPreviewRecapModel(false)
    expect(model.hasWear).toBe(false)
    expect(model.heart).toBeNull()
    expect(model.effort).toBeNull()
  })
})

describe('formatage', () => {
  it('formate comme les maquettes', () => {
    expect(formatScore(14.2)).toBe('14,2')
    expect(formatKg(8420)).toBe('8 420')
    expect(formatTonnes(8420)).toBe('8,4 t')
    expect(formatClock(3492)).toBe('58:12')
    expect(formatMinSec(215)).toBe('3′35')
    expect(formatSignedPct(12)).toBe('+12 %')
    expect(formatSignedPct(0)).toBe('= 0 %')
  })
})

describe('résolution de la FC max', () => {
  const now = new Date('2026-06-01T12:00:00Z')

  it('priorise la saisie manuelle', () => {
    expect(resolveMaxHeartRate({ manualMaxHeartRate: 201, birthYear: 1986 }, now)).toEqual({
      maxHeartRate: 201,
      source: 'manual',
    })
  })

  it('utilise 220 − âge sans saisie manuelle', () => {
    expect(resolveMaxHeartRate({ manualMaxHeartRate: null, birthYear: 1986 }, now)).toEqual({
      maxHeartRate: 180,
      source: 'age',
    })
  })

  it('ignore une saisie manuelle hors bornes', () => {
    expect(resolveMaxHeartRate({ manualMaxHeartRate: 40, birthYear: 1996 }, now)).toEqual({
      maxHeartRate: 190,
      source: 'age',
    })
  })

  it('retombe sur 190 sans donnée ou âge improbable', () => {
    expect(resolveMaxHeartRate(null, now)).toEqual({ maxHeartRate: 190, source: 'default' })
    expect(resolveMaxHeartRate({ birthYear: 2024 }, now).source).toBe('default')
    expect(resolveMaxHeartRate({ birthYear: 1900 }, now).source).toBe('default')
  })
})

describe('records sans charge', () => {
  it('traction : record en reps, escalier et écart en reps', () => {
    const pullUps = (reps: number) => [
      { key: 'pullup', exerciseId: 'pullup', name: 'Tractions', sets: [{ weightKg: null, reps }] },
    ]
    const model = buildRecapModel({
      workout: workout({ exercises: pullUps(14) }),
      history: [
        {
          id: 'h1',
          title: 'Dos',
          startedAt: '2026-12-08T17:00:00.000Z',
          endedAt: '2026-12-08T17:20:00.000Z',
          exercises: pullUps(12),
        },
      ],
      records: [{ exerciseId: 'pullup', weightKg: null, reps: 14, previousBest: 12 }],
      bodyIntensities: {},
      kcal: 0,
    })
    expect(model.bestRecord).toMatchObject({ weightKg: null, reps: 14, delta: 2 })
    expect(model.recordSteps.at(-1)).toBe(14)
    expect(model.bestSet).toMatchObject({ name: 'Tractions', reps: 14 })

    const snapshot = buildFeedPostSnapshot(model)
    // Une ancienne app lit `bestRecord` en kg : il reste vide plutôt que d'afficher « 0 kg ».
    expect(snapshot.bestRecord).toBeNull()
    expect(snapshot.unloadedRecord).toEqual({ name: 'Tractions', reps: 14, durationSeconds: null })
    expect(parseFeedPostSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot)
  })
})

it('un lest garde ses décimales et son « + »', () => {
  const pullUp = { weightKg: 12.5, reps: 5, durationSeconds: null }
  expect(formatPerformance({ ...pullUp, isAddedLoad: true })).toEqual({ value: '+12,5', unit: 'kg' })
  expect(formatPerformance({ ...pullUp, weightKg: 100 })).toEqual({ value: '100', unit: 'kg' })
})

it('séance allégée : aucune comparaison avec les séances complètes', () => {
  const previous = { ...workout({ startedAt: '2026-01-01T10:00:00.000Z', endedAt: '2026-01-01T11:00:00.000Z' }), id: 'w0' }
  const input = { workout: { ...workout(), startedAt: '2026-01-08T10:00:00.000Z', endedAt: '2026-01-08T11:00:00.000Z' }, history: [previous], records: [], bodyIntensities: {}, kcal: 0 }
  expect(buildRecapModel(input).tonnageChange).not.toBeNull()
  expect(buildRecapModel({ ...input, adjusted: true })).toMatchObject({ tonnageChange: null, progressions: [], load: { deltaVsAverage: null } })
})
