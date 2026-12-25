import { describe, expect, it } from 'vitest'

import { detectWorkoutPersonalRecords } from '@/lib/stats/personal-records'
import { countWorkoutPersonalRecords } from '@/lib/stats/workout-metrics'
import { line, workout } from '@/lib/stats/workout-fixture'

const before = (...lines: ReturnType<typeof line>[]) => workout('2026-11-01T10:00:00Z', ...lines)
const today = (...lines: ReturnType<typeof line>[]) => workout('2026-12-20T10:00:00Z', ...lines)
const records = (current: ReturnType<typeof workout>, ...history: ReturnType<typeof workout>[]) =>
  detectWorkoutPersonalRecords(current, history)

describe('records sans charge', () => {
  it('reps : bat l’historique, avec l’ancienne valeur', () => {
    expect(records(today(line('Pull Up', [10, 14, 13])), before(line('Pull Up', [12])))).toEqual([
      expect.objectContaining({ kinds: ['reps'], reps: 14, weightKg: null, previousBest: 12 }),
    ])
  })

  it('ni première fois, ni égalité', () => {
    expect(records(today(line('Pull Up', [14])))).toEqual([])
    expect(records(today(line('Pull Up', [12])), before(line('Pull Up', [12])))).toEqual([])
  })

  it('durée : gainage oui, étirement non', () => {
    const hold = (name: string, seconds: number) => line(name, [{ duration_seconds: seconds }])
    expect(records(today(hold('Plank', 90)), before(hold('Plank', 60)))).toEqual([
      expect.objectContaining({ kinds: ['duration'], durationSeconds: 90, previousBest: 60 }),
    ])
    const stretch = 'Hamstring Stretch'
    expect(records(today(hold(stretch, 90)), before(hold(stretch, 60)))).toEqual([])
  })

  it('assistance exclue : plus d’aide ne fait pas un record', () => {
    const name = 'Assisted Pull Up'
    expect(records(today(line(name, [14])), before(line(name, [8])))).toEqual([])
  })

  it('une série lestée n’efface pas l’historique sans lest', () => {
    const history = before(line('Pull Up', [12, [15, 5]]))
    expect(records(today(line('Pull Up', [13])), history)).toHaveLength(1)
  })
})

describe('records lestés', () => {
  it('tractions : lest d’abord, puis reps au même lest, jamais de 1RM', () => {
    const history = before(line('Pull Up', [[5, 20]]))
    expect(records(today(line('Pull Up', [[3, 25]])), history)[0]?.kinds).toEqual(['addedLoad'])
    expect(records(today(line('Pull Up', [[6, 20]])), history)[0]?.kinds).toEqual([
      'volume',
      'addedLoad',
    ])
    expect(records(today(line('Pull Up', [[5, 20]])), history)).toEqual([])
  })

  it('une séance peut battre le lest et les reps', () => {
    const history = before(line('Pull Up', [12, [5, 20]]))
    const hits = records(today(line('Pull Up', [[5, 25], 13])), history)
    expect(hits.map(({ weightKg, reps }) => [weightKg, reps])).toEqual([
      [25, 5],
      [null, 13],
    ])
  })
})

it('compare à une séance plus ancienne que les 100 dernières si elle est fournie', () => {
  const recent = Array.from({ length: 100 }, (_, index) =>
    workout(new Date(Date.UTC(2026, 5, 1 + index)).toISOString(), line('Pull Up', [10])),
  )
  const old = workout('2024-01-01T10:00:00Z', line('Pull Up', [15]))
  expect(records(today(line('Pull Up', [12])), ...recent)).toHaveLength(1)
  expect(records(today(line('Pull Up', [12])), ...recent, old)).toEqual([])
})

it('badges : décompte inchangé, en charge seule', () => {
  const history = [before(line('Pull Up', [12]), line('Squat', [[5, 100]], { equipment: 'barbell' }))]
  const current = today(
    line('Pull Up', [20]),
    line('Plank', [{ duration_seconds: 90 }]),
    line('Squat', [[5, 105]], { equipment: 'barbell' }),
  )
  expect(countWorkoutPersonalRecords(current, history)).toBe(1)
})
