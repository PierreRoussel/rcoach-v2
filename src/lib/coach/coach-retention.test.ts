import { describe, expect, it } from 'vitest'

import {
  buildCoachRetention,
  formatFollowDuration,
  lastMonths,
  type RetentionProgram,
  type RetentionRelation,
} from '@/lib/coach/coach-retention'

// Dates sans « Z » : lues en heure locale, comme l'app.
const NOW = new Date('2026-12-18T10:00:00')

function relation(overrides: Partial<RetentionRelation> & { athlete_id: string | null }): RetentionRelation {
  return {
    id: `rel-${overrides.athlete_id ?? Math.random()}`,
    status: 'active',
    created_at: '2026-01-10T10:00:00',
    label: overrides.athlete_id ?? 'Invitation',
    ...overrides,
  }
}

function workout(userId: string, startedAt: string, programSessionId: string | null = null) {
  return { user_id: userId, started_at: startedAt, program_session_id: programSessionId }
}

function monthOf(result: ReturnType<typeof buildCoachRetention>, key: string) {
  const month = result.months.find((entry) => entry.monthKey === key)
  if (!month) throw new Error(`mois ${key} absent`)
  return month
}

describe('lastMonths', () => {
  it('renvoie les 12 derniers mois, du plus ancien au mois en cours', () => {
    const months = lastMonths(NOW, 12)
    expect(months).toHaveLength(12)
    expect(months[0]?.key).toBe('2026-01')
    expect(months[11]?.key).toBe('2026-12')
    expect(months[11]?.label).toBe('déc. 2026')
  })
})

describe('buildCoachRetention', () => {
  it('renvoie des mois à zéro et des taux nuls sans client', () => {
    const result = buildCoachRetention({ relations: [], workouts: [], programs: [], now: NOW })
    expect(result.months).toHaveLength(12)
    expect(result.months.every((month) => month.active + month.paused + month.hidden === 0)).toBe(true)
    expect(result.months.every((month) => month.adherencePct === null)).toBe(true)
    expect(result.milestones.map((milestone) => milestone.ratePct)).toEqual([null, null, null])
    expect(result.clientCount).toBe(0)
    expect(result.averageFollowDays).toBeNull()
    expect(result.adherencePct).toBeNull()
    expect(result.atRiskCount).toBe(0)
  })

  it('ignore les invitations, les invitations archivées sans réponse et le profil du coach', () => {
    const result = buildCoachRetention({
      relations: [
        relation({ athlete_id: null, status: 'pending' }),
        relation({ athlete_id: null, status: 'archived', archived_at: '2026-03-01T10:00:00' }),
        relation({ athlete_id: 'self' }),
      ],
      workouts: [],
      programs: [],
      selfId: 'self',
      now: NOW,
    })
    expect(result.clientCount).toBe(0)
    expect(monthOf(result, '2026-03').left).toBe(0)
  })

  it('laisse vide un mois sans client suivi, entre un départ et une arrivée', () => {
    const result = buildCoachRetention({
      relations: [
        relation({ athlete_id: 'a', status: 'archived', created_at: '2026-02-05T10:00:00', archived_at: '2026-03-20T10:00:00' }),
        relation({ athlete_id: 'b', created_at: '2026-06-02T10:00:00' }),
      ],
      workouts: [],
      programs: [],
      now: NOW,
    })
    const april = monthOf(result, '2026-04')
    expect(april.active + april.paused + april.hidden).toBe(0)
    expect(monthOf(result, '2026-03')).toMatchObject({ hidden: 1, left: 1 })
    expect(monthOf(result, '2026-02')).toMatchObject({ hidden: 1, arrived: 1 })
    expect(monthOf(result, '2026-06')).toMatchObject({ paused: 1, arrived: 1 })
  })

  it('compte un client revenu après une pause : actif, en pause, puis de nouveau actif', () => {
    const result = buildCoachRetention({
      relations: [relation({ athlete_id: 'a', created_at: '2026-08-01T10:00:00' })],
      workouts: [workout('a', '2026-08-12T18:00:00'), workout('a', '2026-10-03T18:00:00')],
      programs: [],
      now: NOW,
    })
    expect(monthOf(result, '2026-08')).toMatchObject({ active: 1, paused: 0 })
    expect(monthOf(result, '2026-09')).toMatchObject({ active: 0, paused: 1 })
    expect(monthOf(result, '2026-10')).toMatchObject({ active: 1, paused: 0 })
    expect(monthOf(result, '2026-07')).toMatchObject({ active: 0, paused: 0 })
  })

  it('range une séance dans le mois de son heure locale', () => {
    const result = buildCoachRetention({
      relations: [relation({ athlete_id: 'a' }), relation({ athlete_id: 'b' })],
      workouts: [workout('a', '2026-11-30T23:30:00'), workout('b', '2026-12-01T00:15:00')],
      programs: [],
      now: NOW,
    })
    expect(monthOf(result, '2026-11')).toMatchObject({ active: 1, paused: 1 })
    expect(monthOf(result, '2026-12')).toMatchObject({ active: 1, paused: 1 })
  })

  it("compte les mois d'un client archivé en activité non visible", () => {
    const result = buildCoachRetention({
      relations: [
        relation({ athlete_id: 'a', status: 'archived', created_at: '2026-09-15T10:00:00', archived_at: '2026-11-02T10:00:00' }),
      ],
      workouts: [],
      programs: [],
      now: NOW,
    })
    expect(monthOf(result, '2026-10')).toMatchObject({ hidden: 1, active: 0, paused: 0 })
    expect(monthOf(result, '2026-11')).toMatchObject({ hidden: 1, left: 1 })
    expect(monthOf(result, '2026-12')).toMatchObject({ hidden: 0, left: 0 })
  })

  it('calcule la rétention à 30, 60 et 90 jours sur les clients assez anciens', () => {
    const result = buildCoachRetention({
      relations: [
        // Arrivé il y a 200 jours, toujours là : retenu aux trois paliers.
        relation({ athlete_id: 'a', created_at: '2026-06-01T10:00:00' }),
        // Parti au bout de 45 jours : retenu à 30, perdu à 60 et 90.
        relation({ athlete_id: 'b', status: 'archived', created_at: '2026-05-01T10:00:00', archived_at: '2026-06-15T10:00:00' }),
        // Arrivé il y a 40 jours : éligible à 30 seulement.
        relation({ athlete_id: 'c', created_at: '2026-11-08T10:00:00' }),
      ],
      workouts: [],
      programs: [],
      now: NOW,
    })
    expect(result.milestones).toEqual([
      { days: 30, eligible: 3, retained: 3, ratePct: 100 },
      { days: 60, eligible: 2, retained: 1, ratePct: 50 },
      { days: 90, eligible: 2, retained: 1, ratePct: 50 },
    ])
    // (200 + 45 + 40) / 3 = 95
    expect(result.averageFollowDays).toBe(95)
  })

  it("mesure l'adhérence par mois : séances prévues passées, faites ou non", () => {
    const program: RetentionProgram = {
      id: 'p1',
      name: 'Force',
      athlete_id: 'a',
      // Lundi 23 novembre 2026, 4 semaines.
      start_date: '2026-11-23',
      duration_weeks: 4,
      is_template: false,
      program_sessions: [
        { id: 's1', week_index: 0, day_of_week: 0 }, // lun. 23 nov.
        { id: 's2', week_index: 0, day_of_week: 2 }, // mer. 25 nov.
        { id: 's3', week_index: 1, day_of_week: 0 }, // lun. 30 nov.
        { id: 's4', week_index: 1, day_of_week: 2 }, // mer. 2 déc.
        { id: 's5', week_index: 2, day_of_week: 0 }, // lun. 7 déc.
        { id: 's6', week_index: 3, day_of_week: 4 }, // ven. 18 déc. : aujourd'hui, pas encore due
      ],
    }
    const result = buildCoachRetention({
      relations: [relation({ athlete_id: 'a', created_at: '2026-11-01T10:00:00' })],
      workouts: [
        workout('a', '2026-11-23T18:00:00', 's1'),
        workout('a', '2026-11-26T18:00:00'), // décalée d'un jour : compte pour s2
        workout('a', '2026-12-07T18:00:00', 's5'),
      ],
      programs: [program],
      now: NOW,
    })
    expect(monthOf(result, '2026-11')).toMatchObject({ planned: 3, plannedDone: 2, adherencePct: 67 })
    expect(monthOf(result, '2026-12')).toMatchObject({ planned: 2, plannedDone: 1, adherencePct: 50 })
    expect(result.adherencePct).toBe(60)
  })

  it("n'impute pas l'adhérence aux clients archivés (séances invisibles)", () => {
    const result = buildCoachRetention({
      relations: [
        relation({ athlete_id: 'a', status: 'archived', created_at: '2026-10-01T10:00:00', archived_at: '2026-12-10T10:00:00' }),
      ],
      workouts: [],
      programs: [
        {
          id: 'p1',
          name: 'Force',
          athlete_id: 'a',
          start_date: '2026-11-02',
          duration_weeks: 2,
          program_sessions: [{ id: 's1', week_index: 0, day_of_week: 0 }],
        },
      ],
      now: NOW,
    })
    expect(result.adherencePct).toBeNull()
  })

  it('compte les clients à risque avec les signaux du bloc « Qui a besoin de vous »', () => {
    const result = buildCoachRetention({
      relations: [
        relation({ athlete_id: 'idle', created_at: '2026-09-01T10:00:00' }),
        relation({ athlete_id: 'fine', created_at: '2026-09-01T10:00:00' }),
        relation({ athlete_id: null, status: 'pending', created_at: '2026-11-01T10:00:00' }),
      ],
      workouts: [workout('idle', '2026-11-20T18:00:00'), workout('fine', '2026-12-17T18:00:00')],
      programs: [],
      now: NOW,
    })
    // L'invitation sans réponse n'est pas un client à risque.
    expect(result.atRiskCount).toBe(1)
    expect(result.atRiskHighCount).toBe(1)
  })
})

describe('formatFollowDuration', () => {
  it('écrit la durée en clair', () => {
    expect(formatFollowDuration(1)).toBe('1 jour')
    expect(formatFollowDuration(20)).toBe('20 jours')
    expect(formatFollowDuration(30)).toBe('1 mois')
    expect(formatFollowDuration(102)).toBe('3 mois et 12 jours')
    expect(formatFollowDuration(430)).toBe('1 an et 2 mois')
  })
})
