import { describe, expect, it } from 'vitest'

import {
  buildDietSummary,
  buildHabitGrid,
  averageWorkoutHeartRate,
  buildMonthCalendar,
  completedPrescriptions,
  buildWeeklyAttendance,
  computeAdherence,
  computeEngagementRisk,
  pairPlannedSessions,
  pickCurrentProgram,
  plannedSessionsFromPrograms,
  type InsightProgram,
  type InsightWorkout,
  type PlannedSession,
} from '@/lib/coach/client-insights'

const now = new Date('2026-06-20T12:00:00')

function workout(iso: string, overrides: Partial<InsightWorkout> = {}): InsightWorkout {
  return {
    id: iso,
    started_at: iso,
    workout_exercises: [
      {
        exercise: { name: 'Squat', muscle_group: 'legs' },
        sets: [{ weight_kg: 100, reps: 5, set_type: 'normal', rpe: 8 }],
      },
    ],
    ...overrides,
  }
}

function daysAgo(days: number, hour = 18) {
  const date = new Date(now)
  date.setDate(date.getDate() - days)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

const planned = (id: string, dateKey: string): PlannedSession => ({
  id,
  programId: 'p',
  dateKey,
  title: 'Séance',
  timeLocal: null,
})

describe('client-insights', () => {
  it('flags a client who stopped training as at risk', () => {
    const workouts = [30, 33, 36, 40, 43, 47, 50].map((d) => workout(daysAgo(d)))
    const risk = computeEngagementRisk({ workouts, now })
    expect(risk.level).toBe('risk')
    expect(risk.signals.map((s) => s.id)).toEqual(['inactivity', 'frequency'])
  })

  it('keeps a regular client engaged', () => {
    const workouts = [1, 3, 5, 8, 10, 12, 15, 17, 19, 22, 24, 26].map((d) => workout(daysAgo(d)))
    const risk = computeEngagementRisk({ workouts, now })
    expect(risk.score).toBe(0)
    expect(risk.level).toBe('ok')
  })

  it('detects missed planned sessions and stopped diet logging', () => {
    const workouts = [workout(daysAgo(2))]
    const sessions = [3, 5, 7, 9].map((d, i) =>
      planned(`s${i}`, daysAgo(d).slice(0, 10)),
    )
    const risk = computeEngagementRisk({
      workouts,
      planned: sessions,
      mealDates: ['2026-06-01', '2026-06-05'],
      now,
    })
    expect(risk.signals.map((s) => s.id)).toContain('missed')
    expect(risk.signals.map((s) => s.id)).toContain('diet')
  })

  it('detects a drop in perceived effort', () => {
    const rpe = (v: number): InsightWorkout['workout_exercises'] => [
      { exercise: null, sets: [{ weight_kg: 50, reps: 5, set_type: 'normal', rpe: v }] },
    ]
    const workouts = [
      ...[1, 4, 7, 10].map((d) => workout(daysAgo(d), { workout_exercises: rpe(6) })),
      ...[16, 20, 24, 28, 32, 36].map((d) => workout(daysAgo(d), { workout_exercises: rpe(8.5) })),
    ]
    expect(computeEngagementRisk({ workouts, now }).signals.map((s) => s.id)).toContain('rpe')
  })

  it('matches planned sessions by link or by date', () => {
    const sessions = [planned('a', '2026-06-15'), planned('b', '2026-06-17'), planned('c', '2026-06-19')]
    const workouts = [
      workout('2026-06-16T18:00:00', { program_session_id: 'a' }),
      workout('2026-06-17T07:00:00'),
    ]
    expect(computeAdherence(sessions, workouts, now, 28)).toEqual({ planned: 3, done: 2, rate: 67 })
  })

  it('builds weekly attendance and habits', () => {
    const workouts = [workout('2026-06-15T07:00:00'), workout('2026-06-17T19:00:00')]
    const weeks = buildWeeklyAttendance(workouts, [planned('a', '2026-06-16')], now, 2)
    expect(weeks.at(-1)).toMatchObject({ weekStart: '2026-06-15', done: 2, planned: 1, volume: 1000 })
    const habits = buildHabitGrid(workouts, now)
    expect(habits.total).toBe(2)
    expect(habits.counts[0][0]).toBe(1)
    expect(habits.counts[3][2]).toBe(1)
  })

  it('summarises diet against target', () => {
    const diet = buildDietSummary(
      [
        { logged_date: '2026-06-19', calories: 1800, protein_g: 100, carbs_g: 200, fat_g: 60 },
        { logged_date: '2026-06-20', calories: 2200 },
      ],
      2000,
      now,
      7,
    )
    expect(diet.loggedDays).toBe(2)
    expect(diet.avgKcal).toBe(2000)
    expect(diet.targetDeltaPct).toBe(0)
    expect(diet.days).toHaveLength(7)
  })

  it('places program sessions on the calendar', () => {
    const program: InsightProgram = {
      id: 'p',
      name: 'Force',
      start_date: '2026-06-01',
      duration_weeks: 4,
      program_sessions: [
        { id: 's1', week_index: 0, day_of_week: 0 },
        { id: 's2', week_index: 2, day_of_week: 4 },
        { id: 's3', week_index: 3, day_of_week: 2 },
      ],
    }
    expect(pickCurrentProgram([program], now)?.id).toBe('p')
    const sessions = plannedSessionsFromPrograms([program])
    expect(sessions.map((s) => s.dateKey)).toEqual(['2026-06-01', '2026-06-19', '2026-06-24'])
    const days = buildMonthCalendar(now, sessions, [workout('2026-06-01T10:00:00')], now)
    const byKey = new Map(days.map((d) => [d.dateKey, d.status]))
    expect(byKey.get('2026-06-01')).toBe('done')
    expect(byKey.get('2026-06-19')).toBe('missed')
    expect(byKey.get('2026-06-24')).toBe('planned')
  })

  it('gives new clients without sessions a grace period', () => {
    expect(computeEngagementRisk({ workouts: [], clientSince: '2026-06-12T10:00:00', now }).score).toBe(0)
    expect(computeEngagementRisk({ workouts: [], clientSince: '2026-05-01T10:00:00', now }).level).not.toBe('ok')
  })
})

describe('completedPrescriptions', () => {
  it('lists each completed prescription once, latest first', () => {
    const result = completedPrescriptions([
      {
        id: 'w1',
        started_at: '2026-12-01T10:00:00.000Z',
        ended_at: '2026-12-01T11:00:00.000Z',
        coach_prescription_id: 'p1',
        coach_prescription: { id: 'p1', title: 'Haut du corps' },
        workout_exercises: [],
      },
      {
        id: 'w2',
        started_at: '2026-12-05T10:00:00.000Z',
        ended_at: '2026-12-05T11:00:00.000Z',
        coach_prescription_id: 'p1',
        coach_prescription: { id: 'p1', title: 'Haut du corps' },
        workout_exercises: [],
      },
      {
        id: 'w3',
        started_at: '2026-12-03T10:00:00.000Z',
        coach_prescription_id: 'p2',
        coach_prescription: null,
        title: 'Jambes',
        workout_exercises: [],
      },
      { id: 'w4', started_at: '2026-12-04T10:00:00.000Z', workout_exercises: [] },
    ])
    expect(result).toEqual([
      { prescriptionId: 'p1', title: 'Haut du corps', workoutId: 'w2', completedAt: '2026-12-05T11:00:00.000Z' },
      { prescriptionId: 'p2', title: 'Jambes', workoutId: 'w3', completedAt: '2026-12-03T10:00:00.000Z' },
    ])
  })
})

describe('averageWorkoutHeartRate (P1-05)', () => {
  it('averages measured workouts only', () => {
    expect(
      averageWorkoutHeartRate([
        { id: 'a', started_at: '', workout_exercises: [], heart_rate: { avg_bpm: 120, max_bpm: 160 } },
        { id: 'b', started_at: '', workout_exercises: [], heart_rate: { avg_bpm: 131, max_bpm: 172 } },
        { id: 'c', started_at: '', workout_exercises: [], heart_rate: null },
      ]),
    ).toEqual({ avgBpm: 126, maxBpm: 172, measuredCount: 2 })
    expect(averageWorkoutHeartRate([]).avgBpm).toBeNull()
  })
})

describe('pairPlannedSessions', () => {
  it('associe chaque séance prévue à la séance qui l’a honorée', () => {
    const base = { programId: 'p', title: 'Séance', timeLocal: null }
    const planned = [
      { ...base, id: 's1', dateKey: '2026-12-14' },
      { ...base, id: 's2', dateKey: '2026-12-20' },
    ]
    const workout = { id: 'w1', started_at: new Date(2026, 11, 15, 18).toISOString(), workout_exercises: [] }
    const pairs = pairPlannedSessions(planned, [workout])
    expect([...pairs].map(([id, item]) => [id, item.id])).toEqual([['s1', 'w1']])
  })
})
