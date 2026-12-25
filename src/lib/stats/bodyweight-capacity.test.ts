import { describe, expect, it } from 'vitest'

import {
  collectRepEvidence,
  effortQuestionSet,
  estimateRepCapacity,
  exerciseRepCapacity,
  type RepCapacity,
  type RepEvidenceSet,
} from '@/lib/stats/bodyweight-capacity'
import { buildExerciseSessions } from '@/lib/stats/exercise-progression'
import { line, workout } from '@/lib/stats/workout-fixture'

const NOW = new Date('2026-12-25T12:00:00Z')
const DAY_MS = 86_400_000

function evidence(
  reps: number,
  options: Partial<Omit<RepEvidenceSet, 'date'>> & { daysAgo?: number } = {},
): RepEvidenceSet {
  const { daysAgo = 5, ...set } = options
  return {
    id: 's',
    date: new Date(NOW.getTime() - daysAgo * DAY_MS).toISOString(),
    reps,
    addedKg: 0,
    setType: 'normal',
    rpe: null,
    bodyweightKg: 80,
    ...set,
  }
}

function describeCapacity(capacity: RepCapacity): string {
  switch (capacity.status) {
    case 'none':
      return 'rien'
    case 'tested':
      return `réalisé ${capacity.reps}`
    case 'at_least':
      return `au moins ${capacity.reps}`
    case 'estimated':
      return `≈ ${capacity.reps} (${capacity.low} à ${capacity.high})`
  }
}

const estimate = (sets: RepEvidenceSet[], convertAddedLoad = false) =>
  describeCapacity(estimateRepCapacity(sets, NOW, { convertAddedLoad }))

const failure = { setType: 'failure' }

describe('estimateRepCapacity : valeurs de référence', () => {
  it.each<[string, RepEvidenceSet[], string]>([
    ['12 sans RPE', [evidence(12)], 'au moins 12'],
    ['12 à l’échec', [evidence(12, failure)], 'réalisé 12'],
    ['12 à RPE 10', [evidence(12, { rpe: 10 })], 'réalisé 12'],
    ['12 à RPE 8,5', [evidence(12, { rpe: 8.5 })], '≈ 13 (12 à 15)'],
    ['12 à RPE 8', [evidence(12, { rpe: 8 })], '≈ 14 (13 à 17)'],
    ['12 à RPE 7', [evidence(12, { rpe: 7 })], '≈ 15 (14 à 18)'],
    ['12 à RPE 6', [evidence(12, { rpe: 6 })], 'au moins 12'],
    ['25 à RPE 8', [evidence(25, { rpe: 8 })], '≈ 27 (26 à 32)'],
    ['12 sans RPE, puis 8 à l’échec', [evidence(12), evidence(8, failure)], 'au moins 12'],
    ['12 à RPE 8 et 13 sans RPE', [evidence(12, { rpe: 8 }), evidence(13)], '≈ 14 (13 à 17)'],
    ['12 à RPE 8 et 14 à l’échec', [evidence(12, { rpe: 8 }), evidence(14, failure)], 'réalisé 14'],
    ['12 à l’échec il y a 43 jours', [evidence(12, { ...failure, daysAgo: 43 })], 'rien'],
    ['échauffement', [evidence(12, { setType: 'warmup' })], 'rien'],
  ])('%s', (_label, sets, expected) => {
    expect(estimate(sets)).toBe(expected)
  })

  it.each<[string, RepEvidenceSet[], string]>([
    ['5 à +20 kg à l’échec', [evidence(5, { ...failure, addedKg: 20 })], '≈ 13 (10 à 16)'],
    ['8 à +10 kg, RPE 8', [evidence(8, { rpe: 8, addedKg: 10 })], '≈ 15 (12 à 18)'],
    ['1 à +20 kg à l’échec', [evidence(1, { ...failure, addedKg: 20 })], '≈ 7 (5 à 9)'],
    [
      'une série sans lest proche de l’échec passe avant le lest',
      [evidence(5, { ...failure, addedKg: 20 }), evidence(10, { rpe: 8 })],
      '≈ 12 (11 à 14)',
    ],
    ['sans pesée', [evidence(5, { ...failure, addedKg: 20, bodyweightKg: null })], 'au moins 5'],
    ['+80 kg : poids du corps saisi par erreur', [evidence(5, { ...failure, addedKg: 80 })], 'au moins 5'],
  ])('traction, %s', (_label, sets, expected) => {
    expect(estimate(sets, true)).toBe(expected)
  })

  it('pompes lestées : aucune conversion', () => {
    expect(estimate([evidence(5, { ...failure, addedKg: 20 })])).toBe('au moins 5')
  })
})

describe('estimateRepCapacity : propriétés', () => {
  it('jamais sous les reps faites, toujours dans sa fourchette', () => {
    for (let reps = 1; reps <= 60; reps += 1) {
      for (let rpe = 6; rpe <= 10; rpe += 0.5) {
        const result = estimateRepCapacity([evidence(reps, { rpe })], NOW, { convertAddedLoad: true })
        if (result.status === 'none') throw new Error('série récente ignorée')
        expect(result.reps).toBeGreaterThanOrEqual(reps)
        if (result.status === 'estimated') {
          expect(result.low).toBeGreaterThanOrEqual(reps)
          expect(result.low).toBeLessThanOrEqual(result.reps)
          expect(result.high).toBeGreaterThanOrEqual(result.reps)
        }
      }
    }
  })

  it('plus de lest à reps égales ne fait jamais baisser l’estimation', () => {
    for (let bodyweightKg = 45; bodyweightKg <= 140; bodyweightKg += 5) {
      for (let reps = 1; reps <= 12; reps += 1) {
        let previous = 0
        for (let addedKg = 2.5; addedKg <= bodyweightKg * 0.6; addedKg += 2.5) {
          const result = estimateRepCapacity(
            [evidence(reps, { ...failure, addedKg, bodyweightKg })],
            NOW,
            { convertAddedLoad: true },
          )
          if (result.status !== 'estimated') continue
          expect(result.reps).toBeGreaterThanOrEqual(previous)
          previous = result.reps
        }
      }
    }
  })
})

describe('exerciseRepCapacity', () => {
  const capacityOf = (exercise: ReturnType<typeof line>, weighInDate = '2026-12-20T08:00:00Z') =>
    exerciseRepCapacity(
      buildExerciseSessions([workout('2026-12-20T10:00:00Z', exercise)], exercise.exercise!.id),
      [{ weight_kg: 80, logged_at: weighInDate }],
      NOW,
    )
  const weightedSet = { reps: 5, weight_kg: 20, set_type: 'failure' }

  it('convertit le lest des tractions, jamais celui des pompes', () => {
    expect(capacityOf(line('Pull Up', [weightedSet]))).toMatchObject({ status: 'estimated', reps: 13 })
    expect(capacityOf(line('Push Up', [weightedSet]))).toMatchObject({ status: 'at_least', reps: 5 })
  })

  it('ignore une pesée à plus de 90 jours', () => {
    expect(capacityOf(line('Pull Up', [weightedSet]), '2026-08-01T08:00:00Z')).toMatchObject({
      status: 'at_least',
    })
  })

  it('rien pour un exercice chargé, assisté ou en durée', () => {
    const barbell = { equipment: 'barbell', exercise: { equipment: 'barbell' } }
    expect(capacityOf(line('Squat', [[5, 100]], barbell))).toBeNull()
    expect(capacityOf(line('Assisted Pull Up', [8]))).toBeNull()
    expect(capacityOf(line('Plank', [{ duration_seconds: 60 }]))).toBeNull()
  })
})

describe('effortQuestionSet', () => {
  const question = (set: RepEvidenceSet, convertAddedLoad = false) =>
    effortQuestionSet(estimateRepCapacity([set], NOW, { convertAddedLoad }), NOW, convertAddedLoad)

  it('demandé pour une série récente sans RPE', () => {
    expect(question(evidence(12))?.reps).toBe(12)
  })

  it('jamais si l’effort est connu, si la série est ancienne ou si la réponse ne sert à rien', () => {
    expect(question(evidence(12, { rpe: 6 }))).toBeNull()
    expect(question(evidence(12, { rpe: 8 }))).toBeNull()
    expect(question(evidence(12, { daysAgo: 8 }))).toBeNull()
    expect(question(evidence(5, { addedKg: 20 }))).toBeNull()
    expect(question(evidence(5, { addedKg: 20 }), true)?.addedKg).toBe(20)
    expect(question(evidence(5, { addedKg: 20, bodyweightKg: null }), true)).toBeNull()
  })
})

it('collectRepEvidence garde l’identifiant de la série, nécessaire pour enregistrer le RPE', () => {
  const sessions = buildExerciseSessions(
    [workout('2026-12-20T10:00:00Z', line('Pull Up', [12, { duration_seconds: 30 }]))],
    'Pull Up',
  )
  expect(collectRepEvidence(sessions, [])).toEqual([
    expect.objectContaining({ id: 'Pull Up-0', reps: 12, addedKg: 0, bodyweightKg: null }),
  ])
})


