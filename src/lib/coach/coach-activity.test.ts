import { describe, expect, it } from 'vitest'

import {
  activityBadgeLabel,
  buildCoachActivity,
  filterCoachActivity,
  groupActivityByDay,
  sessionDayPhrase,
  type CoachActivityInput,
} from '@/lib/coach/coach-activity'
import type { CoachEvent } from '@/lib/coach/coach-events'

// Mercredi 16 décembre 2026, midi (heure locale).
const now = new Date(2026, 11, 16, 12)
const at = (day: number, hour = 18) => new Date(2026, 11, day, hour).toISOString()

const lea = { athleteId: 'lea', name: 'Léa Martin', active: true, since: new Date(2026, 9, 1).toISOString() }
const workout = (id: string, day: number, programSessionId: string | null = null) => ({
  id,
  user_id: 'lea',
  title: 'Haut du corps',
  started_at: at(day),
  ended_at: at(day, 19),
  program_session_id: programSessionId,
  workout_exercises: [],
})
const event = (partial: Partial<CoachEvent>): CoachEvent => ({
  id: 'e1',
  coach_id: 'coach',
  athlete_id: 'lea',
  kind: 'workout_completed',
  workout_id: null,
  created_at: at(14),
  read_at: null,
  ...partial,
})
/** Lundi 14 et mardi 15 prévus, vendredi 18 à venir. */
const program = {
  id: 'p1',
  name: 'Force',
  athlete_id: 'lea',
  start_date: '2026-12-14',
  duration_weeks: 1,
  status: 'active',
  is_template: false,
  program_sessions: [1, 2, 5].map((day) => ({ id: `s${day}`, week_index: 0, day_of_week: day - 1 })),
}
const build = (partial: Partial<CoachActivityInput> = {}) =>
  buildCoachActivity({ clients: [lea], workouts: [], programs: [], events: [], seenAt: null, now, ...partial })

describe('sessionDayPhrase', () => {
  it('parle comme un coach', () => {
    expect(sessionDayPhrase('2026-12-16', now)).toBe('d’aujourd’hui')
    expect(sessionDayPhrase('2026-12-15', now)).toBe('d’hier')
    expect(sessionDayPhrase('2026-12-14', now)).toBe('de lundi')
    expect(sessionDayPhrase('2026-12-02', now)).toBe('du 2 décembre')
  })
})

describe('buildCoachActivity', () => {
  it('annonce la séance de lundi faite et celle d’hier ratée, pas celle à venir', () => {
    const entries = build({ programs: [program], workouts: [workout('w1', 14, 's1')] })
    const texts = entries.map((entry) => `${entry.clientName} ${entry.text}`)
    expect(texts).toEqual(['Léa Martin a raté sa séance d’hier', 'Léa Martin a fait sa séance de lundi'])
    expect(entries[1]).toMatchObject({ kind: 'done', workoutId: 'w1', detail: 'Haut du corps' })
  })

  it('distingue une séance hors programme', () => {
    expect(build({ workouts: [workout('w1', 14)] })[0]!.text).toBe('a fait une séance libre')
  })

  it('marque une séance non lue d’après la notification', () => {
    const [entry] = build({ workouts: [workout('w1', 14)], events: [event({ workout_id: 'w1' })] })
    expect(entry).toMatchObject({ unread: true, eventIds: ['e1'] })
    expect(build({ workouts: [workout('w1', 14)] })[0]!.unread).toBe(false)
  })

  it('affiche une notification plus fraîche que les séances en cache', () => {
    const entries = build({ events: [event({ workout_id: 'w9', created_at: at(16, 11) })] })
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ text: 'a fait une séance', workoutId: 'w9', unread: true })
  })

  it('considère les séances ratées comme lues après « Tout marquer comme lu »', () => {
    const missed = (seenAt: string | null) =>
      build({ programs: [program], workouts: [workout('w1', 14, 's1')], seenAt }).find((e) => e.kind === 'missed')
    expect(missed(null)!.unread).toBe(true)
    expect(missed(now.toISOString())!.unread).toBe(false)
  })

  it('ignore les brouillons et ce qui précède le suivi', () => {
    expect(build({ programs: [{ ...program, status: 'draft' }] })).toEqual([])
    expect(build({ clients: [{ ...lea, since: at(16, 8) }], programs: [program] })).toEqual([])
  })

  it('garde le départ d’un ancien client, sans lien vers sa fiche', () => {
    const entries = build({
      clients: [{ ...lea, active: false }],
      workouts: [workout('w1', 14)],
      events: [event({ kind: 'relation_ended' })],
    })
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ kind: 'ended', clientName: 'Léa Martin', hasRecord: false, unread: true })
  })
})

describe('affichage du fil', () => {
  it('filtre et regroupe par jour', () => {
    const entries = build({ programs: [program], workouts: [workout('w1', 14, 's1')] })
    expect(filterCoachActivity(entries, 'missed').map((entry) => entry.kind)).toEqual(['missed'])
    expect(groupActivityByDay(entries, now).map((day) => day.label)).toEqual(['Aujourd’hui', 'lundi 14 décembre'])
  })

  it('plafonne la pastille', () => {
    expect([0, 3, 12].map(activityBadgeLabel)).toEqual([null, '3', '9+'])
  })
})
