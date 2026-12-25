import { describe, expect, it } from 'vitest'

import {
  formatLineSetSummary,
  formatMetricDelta,
  formatMetricValue,
  hasAddedLoad,
  isBodyweightRepsLine,
  liftsFullBodyweight,
  metricValue,
  resolveMetricTabs,
} from '@/lib/stats/exercise-metric'
import { line } from '@/lib/stats/workout-fixture'

const setsOf = (...sets: Parameters<typeof line>[1]) => line('x', sets).sets

describe('resolveMetricTabs', () => {
  it.each([
    ['reps seules', [setsOf(12, 10)], true, ['maxReps', 'totalReps'], 'maxReps'],
    ['lest seul', [setsOf([5, 20])], true, ['addedLoad'], 'addedLoad'],
    ['mélange', [setsOf([5, 20], 12, 10)], true, ['addedLoad', 'maxReps', 'totalReps'], 'maxReps'],
    ['durée', [setsOf({ duration_seconds: 60 })], false, ['duration'], 'duration'],
    ['distance', [setsOf({ distance_km: 5 })], false, ['distance'], 'distance'],
    ['charge à 0', [setsOf([12, 0])], false, ['maxReps', 'totalReps'], 'maxReps'],
    ['charge', [setsOf([5, 100])], false, ['oneRm'], 'oneRm'],
    ['échauffement seul', [setsOf({ reps: 12, set_type: 'warmup' })], false, [], null],
    ['aucune séance', [], false, [], null],
  ])('%s', (_label, sessions, fullBodyweight, metrics, defaultMetric) => {
    expect(resolveMetricTabs(sessions, fullBodyweight)).toEqual({ metrics, defaultMetric })
  })

  it('à égalité, garde le type de la séance la plus récente', () => {
    expect(resolveMetricTabs([setsOf([5, 20]), setsOf(12)], true).defaultMetric).toBe('maxReps')
    expect(resolveMetricTabs([setsOf(12), setsOf([5, 20])], true).defaultMetric).toBe('addedLoad')
  })
})

describe('metricValue', () => {
  it('à lest égal, retient la série avec le plus de reps', () => {
    expect(metricValue('addedLoad', setsOf([3, 20], [5, 20], [8, 10]))?.set?.reps).toBe(5)
  })

  it('le max de reps ignore les séries lestées et l’échauffement', () => {
    const sets = setsOf([15, 10], 12, { reps: 20, set_type: 'warmup' })
    expect(metricValue('maxReps', sets)?.value).toBe(12)
    expect(metricValue('totalReps', sets)?.value).toBe(27)
  })
})

describe('liftsFullBodyweight', () => {
  it('tractions et dips publics, et leurs copies', () => {
    expect(liftsFullBodyweight({ name: 'Pull Up', is_public: true })).toBe(true)
    expect(
      liftsFullBodyweight({
        name: 'Mes tractions',
        is_public: false,
        forked_from: { name: 'Chin Up', is_public: true },
      }),
    ).toBe(true)
  })

  it('ni un exercice privé homonyme, ni les pompes, ni une variante hors liste', () => {
    expect(liftsFullBodyweight({ name: 'Pull Up', is_public: false })).toBe(false)
    expect(liftsFullBodyweight({ name: 'Push Up', is_public: true })).toBe(false)
    expect(liftsFullBodyweight({ name: 'Assisted Pull Up', is_public: true })).toBe(false)
  })
})

describe('type de ligne', () => {
  it('un exercice chargé réglé sur « poids du corps » garde son 1RM', () => {
    const squat = line('Squat', [[5, 100]], { equipment: 'barbell', tracking_mode: 'bodyweight' })
    expect(
      resolveMetricTabs([squat.sets], liftsFullBodyweight(squat.exercise)).metrics,
    ).toEqual(['oneRm'])
  })

  it('exclut l’assistance, dont l’aide n’est pas enregistrée', () => {
    expect(isBodyweightRepsLine(line('Pull Up', []))).toBe(true)
    expect(isBodyweightRepsLine(line('Assisted chin-ups', []))).toBe(false)
    expect(isBodyweightRepsLine(line('Plank', []))).toBe(false)
  })

  it('écrit le lest avec un « + », la charge comme avant', () => {
    const pullUp = line('Pull Up', [[8, 22.5]])
    const bench = line('Bench Press', [[8, 20]], { equipment: 'barbell' })
    expect(hasAddedLoad(pullUp)).toBe(true)
    expect(formatLineSetSummary(pullUp.sets[0]!, pullUp)).toBe('8 × +22,5 kg')
    expect(formatLineSetSummary(bench.sets[0]!, bench)).toBe('8x20kg')
  })
})

it('formate valeurs et écarts dans leur unité', () => {
  expect(formatMetricValue('maxReps', 14)).toBe('14 reps')
  expect(formatMetricValue('maxReps', 1)).toBe('1 rep')
  expect(formatMetricValue('addedLoad', 20)).toBe('+20 kg')
  expect(formatMetricValue('duration', 70)).toBe('1:10')
  expect(formatMetricDelta('duration', 15)).toBe('+15 s')
  expect(formatMetricDelta('addedLoad', -5)).toBe('−5 kg')
  expect(formatMetricDelta('maxReps', 2)).toBe('+2 reps')
})
