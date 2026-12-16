import { describe, expect, it } from 'vitest'

import { coachEventBadgeLabel, summarizeCoachEvents, type CoachEvent } from './coach-events'

const event = (over: Partial<CoachEvent>): CoachEvent => ({
  id: Math.random().toString(),
  coach_id: 'c',
  athlete_id: 'a',
  kind: 'workout_completed',
  workout_id: null,
  created_at: '2026-12-16T10:00:00Z',
  read_at: null,
  ...over,
})

describe('coach events (P1-12)', () => {
  it('regroupe les non lus par athlète', () => {
    const summary = summarizeCoachEvents([
      event({ kind: 'accepted' }),
      event({}),
      event({}),
      event({ athlete_id: 'b', read_at: '2026-12-16T11:00:00Z' }),
    ])
    expect(summary.get('a')).toEqual({ unread: 3, accepted: true, ended: false, workouts: 2 })
    expect(summary.has('b')).toBe(false)
    expect(coachEventBadgeLabel(summary.get('a'))).toBe('Invitation acceptée · 2 nouvelles séances')
  })

  it('fin de relation prioritaire, rien si aucun non lu', () => {
    const summary = summarizeCoachEvents([event({ kind: 'relation_ended' }), event({})])
    expect(coachEventBadgeLabel(summary.get('a'))).toBe('A quitté le suivi')
    expect(coachEventBadgeLabel(undefined)).toBeNull()
  })
})
