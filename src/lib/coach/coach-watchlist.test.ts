import { describe, expect, it } from 'vitest'

import {
  buildCoachWatchlist,
  watchlistMailto,
  type WatchlistInput,
  type WatchlistRelation,
} from '@/lib/coach/coach-watchlist'

// Jeudi 18 juin 2026, midi (heure locale) : semaine du lundi 15 juin.
const now = new Date('2026-06-18T12:00:00')

const relation = (overrides: Partial<WatchlistRelation> & { athlete_id: string | null }): WatchlistRelation => ({
  id: `rel-${overrides.athlete_id ?? overrides.invited_email}`,
  status: 'active',
  created_at: '2026-01-01T10:00:00',
  label: overrides.athlete_id ?? 'Invité',
  ...overrides,
})

const workout = (user_id: string, started_at: string, program_session_id: string | null = null) => ({
  id: `${user_id}-${started_at}`,
  user_id,
  started_at,
  program_session_id,
  workout_exercises: [],
})

function build(partial: Partial<WatchlistInput>) {
  return buildCoachWatchlist({ relations: [], workouts: [], programs: [], now, ...partial })
}

describe('buildCoachWatchlist', () => {
  it('ignore un client actif et régulier', () => {
    const items = build({
      relations: [relation({ athlete_id: 'a' })],
      workouts: [workout('a', '2026-06-17T18:00:00'), workout('a', '2026-06-15T18:00:00')],
    })
    expect(items).toEqual([])
  })

  it('signale un client sans séance depuis 7 jours, plus fort après 14 jours', () => {
    const items = build({
      relations: [relation({ athlete_id: 'a', label: 'Alice' }), relation({ athlete_id: 'b', label: 'Bob' })],
      workouts: [workout('a', '2026-06-11T09:00:00'), workout('b', '2026-06-01T09:00:00')],
    })
    expect(items.map((item) => [item.label, item.severity, item.signals[0].reason])).toEqual([
      ['Bob', 'high', 'Aucune séance depuis 17 jours'],
      ['Alice', 'medium', 'Aucune séance depuis 7 jours'],
    ])
  })

  it('compte les jours calendaires dans le fuseau local', () => {
    // Jeudi 11 juin 23 h 30 → jeudi 18 juin 0 h 30 : 6 jours et 1 heure écoulés, mais 7 jours calendaires.
    const items = buildCoachWatchlist({
      relations: [relation({ athlete_id: 'a' })],
      workouts: [workout('a', '2026-06-11T23:30:00')],
      programs: [],
      now: new Date('2026-06-18T00:30:00'),
    })
    expect(items[0]?.signals[0].reason).toBe('Aucune séance depuis 7 jours')
  })

  it("signale un client sans aucune séance depuis son arrivée, mais pas un nouveau client (< 7 jours)", () => {
    const items = build({
      relations: [
        relation({ athlete_id: 'old', created_at: '2026-06-01T10:00:00', label: 'Ancien' }),
        relation({ athlete_id: 'new', created_at: '2026-06-14T10:00:00', label: 'Nouveau' }),
        relation({ athlete_id: 'gone', created_at: '2025-01-01T10:00:00', label: 'Parti' }),
      ],
    })
    expect(items.map((item) => [item.label, item.signals[0].reason])).toEqual([
      ['Ancien', 'Aucune séance depuis son arrivée, il y a 17 jours'],
      ['Parti', 'Aucune séance depuis plus de 8 semaines'],
    ])
  })

  it('exclut le profil sportif du coach et les relations archivées', () => {
    const items = build({
      selfId: 'me',
      relations: [relation({ athlete_id: 'me' }), relation({ athlete_id: 'x', status: 'archived' })],
    })
    expect(items).toEqual([])
  })

  it('signale les séances planifiées non faites cette semaine (tolérance ±1 jour)', () => {
    const program = {
      id: 'p1',
      name: 'Force',
      athlete_id: 'a',
      start_date: '2026-06-01',
      duration_weeks: 8,
      status: 'active',
      is_template: false,
      program_sessions: [
        { id: 's-mon', week_index: 2, day_of_week: 0 },
        { id: 's-tue', week_index: 2, day_of_week: 1 },
        { id: 's-wed', week_index: 2, day_of_week: 2 },
        // Aujourd'hui : pas encore en retard.
        { id: 's-thu', week_index: 2, day_of_week: 3 },
      ],
    }
    const items = build({
      relations: [relation({ athlete_id: 'a' })],
      workouts: [workout('a', '2026-06-16T18:00:00', 's-tue')],
      programs: [program],
    })
    expect(items).toHaveLength(1)
    expect(items[0].signals.map((signal) => signal.reason)).toEqual([
      '2 séances prévues non faites cette semaine (sur 3)',
    ])
    expect(items[0].severity).toBe('high')
  })

  it('signale une baisse nette de fréquence par rapport aux 4 semaines précédentes', () => {
    const baseline = ['2026-05-22', '2026-05-24', '2026-05-27', '2026-05-29', '2026-06-01', '2026-06-03', '2026-06-06', '2026-06-08', '2026-06-10']
    const items = build({
      relations: [relation({ athlete_id: 'a' })],
      workouts: [...baseline.map((day) => workout('a', `${day}T18:00:00`)), workout('a', '2026-06-16T18:00:00')],
    })
    expect(items[0].signals.map((signal) => signal.kind)).toEqual(['frequency_drop'])
    expect(items[0].signals[0].reason).toBe('Fréquence en baisse : 1 séance en 7 jours contre 2,3 par semaine avant')
  })

  it('ne parle pas de baisse pour un client peu régulier', () => {
    const items = build({
      relations: [relation({ athlete_id: 'a' })],
      workouts: [workout('a', '2026-05-25T18:00:00'), workout('a', '2026-06-16T18:00:00')],
    })
    expect(items).toEqual([])
  })

  it('signale un programme terminé sans suivant et propose de l’assigner', () => {
    const items = build({
      relations: [relation({ athlete_id: 'a', contact_email: 'a@example.com' })],
      workouts: [workout('a', '2026-06-17T18:00:00')],
      programs: [
        { id: 'p0', name: 'Base', athlete_id: 'a', start_date: '2026-05-04', duration_weeks: 4, status: 'active', is_template: false, program_sessions: [] },
      ],
    })
    expect(items[0].signals[0].reason).toBe('Programme « Base » terminé le 31 mai, aucun suivant')
    expect(items[0].actions).toEqual(['open_record', 'assign_program'])
  })

  it('ne signale pas un programme terminé si un autre est en cours ou à venir', () => {
    const items = build({
      relations: [relation({ athlete_id: 'a' })],
      workouts: [workout('a', '2026-06-17T18:00:00')],
      programs: [
        { id: 'p0', name: 'Base', athlete_id: 'a', start_date: '2026-05-04', duration_weeks: 4, status: 'active', is_template: false },
        { id: 'p1', name: 'Suite', athlete_id: 'a', start_date: '2026-06-22', duration_weeks: 4, status: 'active', is_template: false },
      ],
    })
    expect(items).toEqual([])
  })

  it('signale les invitations en attente depuis plus de 5 jours, en dernier', () => {
    const items = build({
      relations: [
        relation({ athlete_id: null, id: 'i1', status: 'pending', created_at: '2026-06-01T10:00:00', last_invited_at: '2026-06-10T10:00:00', invited_email: 'x@example.com', label: 'x@example.com' }),
        relation({ athlete_id: null, id: 'i2', status: 'pending', created_at: '2026-06-15T10:00:00', label: 'récent' }),
        relation({ athlete_id: 'a', label: 'Alice' }),
      ],
      workouts: [workout('a', '2026-06-01T18:00:00')],
    })
    expect(items.map((item) => [item.kind, item.label])).toEqual([
      ['client', 'Alice'],
      ['invite', 'x@example.com'],
    ])
    expect(items[1]).toMatchObject({ severity: 'low', actions: ['resend_invite'] })
    expect(items[1].signals[0].reason).toBe('Invitation sans réponse depuis 8 jours')
  })

  it('propose d’écrire au client seulement si une adresse est connue', () => {
    const items = build({
      relations: [
        relation({ athlete_id: 'a', label: 'Alice', invited_email: 'alice@example.com' }),
        relation({ athlete_id: 'b', label: 'Bob' }),
      ],
      workouts: [workout('a', '2026-06-01T18:00:00'), workout('b', '2026-06-01T18:00:00')],
    })
    expect(items.find((item) => item.label === 'Alice')?.actions).toEqual(['open_record', 'email'])
    expect(items.find((item) => item.label === 'Bob')?.actions).toEqual(['open_record'])
  })
})

describe('watchlistMailto', () => {
  it('prérédige une relance avec le prénom', () => {
    const href = watchlistMailto('alice@example.com', 'Alice Martin')
    expect(href.startsWith('mailto:alice@example.com?subject=')).toBe(true)
    expect(decodeURIComponent(href)).toContain('Bonjour Alice,')
  })

  it("n'utilise pas une adresse email comme prénom", () => {
    expect(decodeURIComponent(watchlistMailto('a@b.fr', 'a@b.fr'))).toContain('Bonjour,')
  })
})
