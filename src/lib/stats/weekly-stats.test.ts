import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { computeTrainingTotals, computeWeeklyStats } from '@/lib/stats/weekly-stats'
import { line, workout } from '@/lib/stats/workout-fixture'

const squat = (...sets: Parameters<typeof line>[1]) =>
  line('Squat', sets, { equipment: 'barbell', exercise: { equipment: 'barbell' } })

describe('computeWeeklyStats, à Paris', () => {
  const originalTimeZone = process.env.TZ
  beforeAll(() => {
    process.env.TZ = 'Europe/Paris'
  })
  afterAll(() => {
    if (originalTimeZone == null) delete process.env.TZ
    else process.env.TZ = originalTimeZone
  })

  it('dimanche 23 h 30 et lundi 0 h 30 tombent dans deux semaines', () => {
    const weeks = computeWeeklyStats(
      [
        workout('2026-12-20T22:30:00Z', squat([5, 100])),
        workout('2026-12-20T23:30:00Z', squat([5, 60])),
      ],
      new Date('2026-12-25T12:00:00Z'),
    )
    expect(weeks).toEqual([
      { week: '2026-12-14', label: '14/12', volume: 500, sets: 1 },
      { week: '2026-12-21', label: '21/12', volume: 300, sets: 1 },
    ])
  })

  it('garde une semaine vide à 0 et passe le changement d’heure sans doublon', () => {
    const weeks = computeWeeklyStats(
      [workout('2026-10-14T10:00:00Z', squat([5, 100]))],
      new Date('2026-11-04T12:00:00Z'),
    )
    expect(weeks.map(({ week, sets }) => [week, sets])).toEqual([
      ['2026-10-12', 1],
      ['2026-10-19', 0],
      ['2026-10-26', 0],
      ['2026-11-02', 0],
    ])
  })
})

it('ne compte pas l’échauffement, compte les séries sans charge', () => {
  const totals = computeTrainingTotals([
    workout(
      '2026-12-20T10:00:00Z',
      squat({ reps: 10, weight_kg: 60, set_type: 'warmup' }, [5, 100]),
      line('Pull Up', [12, 10]),
      line('Plank', [{ duration_seconds: 60 }]),
    ),
  ])
  expect(totals).toEqual({ volume: 500, reps: 27, sets: 4, loadedSets: 1 })
})
