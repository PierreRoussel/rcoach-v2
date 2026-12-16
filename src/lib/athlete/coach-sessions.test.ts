import { describe, expect, it } from 'vitest'

import {
  buildCoachSessionGroups,
  coachProgramOccurrences,
  formatPrescribedSet,
  relativeDueLabel,
} from '@/lib/athlete/coach-sessions'
import type { Program, ProgramSession } from '@/lib/graphql/operations'

// Mercredi 16 décembre 2026
const today = new Date('2026-12-16T09:00:00')

function session(id: string, week: number, day: number): ProgramSession {
  return {
    id,
    week_index: week,
    day_of_week: day,
    workout_template_id: 't',
    sort_order: 0,
    template_snapshot: null,
    workout_template: { id: 't', name: `Séance ${id}` },
  }
}

function program(partial: Partial<Program> & { id: string }): Program {
  return {
    name: 'Prise de masse',
    description: null,
    is_template: false,
    created_at: '2026-12-01',
    start_date: '2026-12-14', // lundi
    status: 'active',
    coach_id: 'c1',
    coach: { id: 'c1', display_name: 'Léa' },
    program_days: [],
    program_sessions: [],
    ...partial,
  }
}

describe('relativeDueLabel', () => {
  it('libellés relatifs', () => {
    expect(relativeDueLabel(new Date('2026-12-16T12:00:00'), today)).toBe('Aujourd’hui')
    expect(relativeDueLabel(new Date('2026-12-17T12:00:00'), today)).toBe('Demain')
    expect(relativeDueLabel(new Date('2026-12-18T12:00:00'), today)).toBe('Dans 2 jours')
    expect(relativeDueLabel(new Date('2026-12-14T12:00:00'), today)).toBe('En retard (2 j)')
    expect(relativeDueLabel(new Date('2026-12-23T12:00:00'), today)).toMatch(/^Mer\.? 23 déc/)
    expect(relativeDueLabel(null, today)).toBe('Sans date')
  })
})

describe('buildCoachSessionGroups', () => {
  it('groupe par coach, trie par date, masque les faites et le lointain', () => {
    const groups = buildCoachSessionGroups(
      [
        program({
          id: 'p1',
          program_sessions: [
            session('far', 2, 0), // 28 déc → hors fenêtre
            session('late', 0, 0), // 14 déc → en retard
            session('done', 0, 1), // 15 déc → faite
            session('soon', 0, 4), // 18 déc
          ],
        }),
        program({
          id: 'p2',
          coach_id: 'c2',
          coach: { id: 'c2', display_name: 'Max' },
          program_sessions: [session('other', 0, 2)], // aujourd'hui
        }),
      ],
      new Set(['done']),
      today,
    )

    expect(groups.map((g) => g.coachName)).toEqual(['Léa', 'Max'])
    const [lea, max] = groups
    expect(lea.visible.map((i) => i.session.id)).toEqual(['late', 'soon'])
    expect(lea.visible[0].status).toBe('overdue')
    expect(lea.visible[1].subtitle).toBe('Prise de masse · S1')
    expect(lea.all.map((i) => i.session.id)).toEqual(['late', 'done', 'soon', 'far'])
    expect(lea.all[1].status).toBe('done')
    expect(max.visible[0].status).toBe('today')
  })

  it('masque le retard au-delà de 7 jours', () => {
    const [group] = buildCoachSessionGroups(
      [
        program({
          id: 'p',
          start_date: '2026-11-30',
          program_sessions: [session('old', 0, 0), session('recent', 1, 2)], // 30 nov, 9 déc
        }),
      ],
      new Set(),
      today,
    )
    expect(group.visible.map((i) => i.session.id)).toEqual(['recent'])
    expect(group.all).toHaveLength(2)
  })

  it('range les programmes terminés à part', () => {
    const [group] = buildCoachSessionGroups(
      [program({ id: 'p', status: 'completed', program_sessions: [session('x', 0, 4)] })],
      new Set(),
      today,
    )
    expect(group.visible).toEqual([])
    expect(group.finishedPrograms.map((p) => p.id)).toEqual(['p'])
  })
})

describe('formatPrescribedSet', () => {
  it('formats', () => {
    expect(formatPrescribedSet({ weightKg: 80, reps: 8, durationSeconds: null, targetRpe: 8 })).toBe('80 kg × 8 · RPE 8')
    expect(formatPrescribedSet({ weightKg: null, reps: null, durationSeconds: 45, targetRpe: null })).toBe('45 s')
    expect(formatPrescribedSet({ weightKg: null, reps: 10, durationSeconds: null, targetRpe: null })).toBe('10 reps')
  })
})

describe('coachProgramOccurrences', () => {
  it('place les séances coach à leur date dans le calendrier', () => {
    const [occ] = coachProgramOccurrences([program({ id: 'p', program_sessions: [session('s1', 0, 4)] })])
    expect(occ.date).toBe('2026-12-18')
    expect(occ.sessionId).toBe('coach-s1')
    expect(occ.workoutTemplateId).toBeNull()
    expect(occ.coach?.session.id).toBe('s1')
  })
})
