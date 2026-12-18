import { describe, expect, it } from 'vitest'

import { buildClientWeeklyReview } from '@/lib/coach/client-weekly-review'
import {
  WEEKLY_REVIEWS_HISTORY_WEEKS,
  buildWeeklyReviewForClient,
  chunkIds,
  filterWeeklyReviewClients,
  groupWeeklyReviewsResponse,
  orderWeeklyReviewClients,
  proteinTargetFromSettings,
  weeklyReviewsVariables,
  type WeeklyReviewsResponse,
} from '@/lib/coach/coach-weekly-reviews'
import type { WatchItem } from '@/lib/coach/coach-watchlist'
import type { CoachClient } from '@/lib/graphql/operations'

// Dates sans fuseau = heure locale : valables quel que soit le TZ de la CI.
const MONDAY = new Date('2026-12-14T00:00:00')
const NOW = new Date('2026-12-18T12:00:00')

function relation(id: string, name: string, extra: Partial<CoachClient> = {}): CoachClient {
  return {
    id: `rel-${id}`,
    coach_id: 'coach',
    athlete_id: id,
    invited_email: `${id}@exemple.fr`,
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    share_body_metrics: false,
    share_nutrition: false,
    athlete: { id, display_name: name },
    ...extra,
  } as CoachClient
}

function watch(athleteId: string, severity: WatchItem['severity']): WatchItem {
  return {
    key: `client:${athleteId}`,
    kind: 'client',
    athleteId,
    label: athleteId,
    email: null,
    signals: [{ kind: 'inactive', severity, reason: 'Aucune séance depuis 9 jours' }],
    severity,
    actions: ['open_record'],
  }
}

describe('orderWeeklyReviewClients', () => {
  const relations = [
    relation('a', 'Zoé Martin'),
    relation('b', 'Bruno Petit', { share_nutrition: true, contact_email: ' bruno@contact.fr ' }),
    relation('c', 'Chloé Durand'),
    relation('self', 'Moi'),
    relation('p', 'Invité', { status: 'pending', athlete_id: null }),
    relation('x', 'Ancien', { status: 'archived' }),
  ]

  it('suit l’ordre de la watchlist, puis les clients sans signal par nom, sans le coach ni les inactifs', () => {
    const ordered = orderWeeklyReviewClients(relations, [watch('c', 'high'), watch('a', 'medium')], 'self')
    expect(ordered.map((client) => client.athleteId)).toEqual(['c', 'a', 'b'])
    expect(ordered[0].watch?.severity).toBe('high')
    expect(ordered[2].watch).toBeNull()
  })

  it('prend l’email de contact en priorité et résout l’opt-in de chaque client', () => {
    const bruno = orderWeeklyReviewClients(relations, [], null).find((client) => client.athleteId === 'b')!
    expect(bruno.email).toBe('bruno@contact.fr')
    expect(bruno.access).toEqual({ nutrition: true, bodyMetrics: false })
  })

  it('ignore les invitations de la watchlist', () => {
    const invite: WatchItem = { ...watch('a', 'low'), kind: 'invite', athleteId: null }
    expect(orderWeeklyReviewClients(relations, [invite], null).every((client) => client.watch == null)).toBe(true)
  })
})

describe('filterWeeklyReviewClients', () => {
  const ordered = orderWeeklyReviewClients(
    [relation('a', 'Zoé Martin'), relation('b', 'Bruno Petit'), relation('c', 'Chloé Durand')],
    [watch('c', 'high')],
    null,
  )

  it('cherche sans accents sur le nom et l’email', () => {
    expect(filterWeeklyReviewClients(ordered, 'zoe', 'all').map((c) => c.athleteId)).toEqual(['a'])
    expect(filterWeeklyReviewClients(ordered, 'b@exemple', 'all').map((c) => c.athleteId)).toEqual(['b'])
  })

  it('« À voir en priorité » ne garde que les clients signalés, dans l’ordre', () => {
    expect(filterWeeklyReviewClients(ordered, '', 'priority').map((c) => c.athleteId)).toEqual(['c'])
    expect(filterWeeklyReviewClients(ordered, 'zoé', 'priority')).toEqual([])
  })
})

describe('chunkIds', () => {
  it('découpe en lots fixes', () => {
    expect(chunkIds(['a', 'b', 'c', 'd', 'e'], 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']])
    expect(chunkIds([], 2)).toEqual([])
  })
})

describe('weeklyReviewsVariables', () => {
  it('borne la requête à la semaine, la précédente et l’historique des records', () => {
    const clients = orderWeeklyReviewClients(
      [
        relation('a', 'A', { share_nutrition: true }),
        relation('b', 'B', { share_body_metrics: true }),
        relation('c', 'C'),
      ],
      [],
      null,
    )
    const variables = weeklyReviewsVariables(MONDAY, clients)
    expect(variables.athleteIds).toEqual(['a', 'b', 'c'])
    // Nutrition et poids : seulement les clients qui les partagent.
    expect(variables.nutritionIds).toEqual(['a'])
    expect(variables.weightIds).toEqual(['b'])
    expect(variables.from).toBe(new Date('2026-12-07T00:00:00').toISOString())
    expect(variables.until).toBe(new Date('2026-12-22T00:00:00').toISOString())
    expect(variables.weekStart).toBe(MONDAY.toISOString())
    // 16 semaines avant le lundi : « 4 derniers mois » comme la fiche client.
    expect(WEEKLY_REVIEWS_HISTORY_WEEKS).toBe(16)
    expect(variables.historyFrom).toBe(new Date('2026-08-24T00:00:00').toISOString())
    expect(variables.mealsFrom).toBe('2026-12-14')
    expect(variables.mealsTo).toBe('2026-12-20')
  })
})

describe('proteinTargetFromSettings', () => {
  it('dérive les grammes de protéines de la cible calorique', () => {
    expect(proteinTargetFromSettings({ daily_calorie_target: 2000, protein_pct: '30' })).toBe(150)
    expect(proteinTargetFromSettings({ daily_calorie_target: null, protein_pct: 30 })).toBeNull()
    expect(proteinTargetFromSettings(null)).toBeNull()
  })
})

const set = (weight_kg: number, reps: number) => ({ weight_kg, reps, set_type: 'normal', rpe: 8 })

const RESPONSE: WeeklyReviewsResponse = {
  workouts: [
    {
      id: 'w1',
      user_id: 'a',
      started_at: new Date('2026-12-15T18:00:00').toISOString(),
      program_session_id: 'ps-1',
      workout_exercises: [{ exercise: { name: 'Squat', muscle_group: 'quadriceps' }, sets: [set(110, 5)] }],
    },
    {
      id: 'w0',
      user_id: 'a',
      started_at: new Date('2026-12-08T18:00:00').toISOString(),
      workout_exercises: [{ exercise: { name: 'Squat', muscle_group: 'quadriceps' }, sets: [set(100, 5)] }],
    },
  ],
  history: [
    {
      id: 'h1',
      user_id: 'a',
      started_at: new Date('2026-10-01T18:00:00').toISOString(),
      workout_exercises: [{ exercise: { name: 'Squat' }, sets: [{ weight_kg: 105, reps: 5, set_type: 'normal' }] }],
    },
  ],
  meal_log_entries: [
    { user_id: 'a', logged_date: '2026-12-15', calories: 2200, protein_g: 140 },
    { user_id: 'a', logged_date: '2026-12-16', calories: 2400, protein_g: 160 },
  ],
  nutrition_settings: [{ user_id: 'a', daily_calorie_target: 2000, protein_pct: 30 }],
  weight_entries: [{ user_id: 'a', weight_kg: '79.4', logged_at: new Date('2026-12-16T08:00:00').toISOString() }],
  weight_before: [{ user_id: 'a', weight_kg: '80', logged_at: new Date('2026-12-01T08:00:00').toISOString() }],
}

const PROGRAMS = [
  {
    id: 'p1',
    name: 'Force',
    athlete_id: 'a',
    start_date: '2026-12-14',
    duration_weeks: 4,
    status: 'active',
    is_template: false,
    program_sessions: [
      { id: 'ps-1', week_index: 0, day_of_week: 1, template_snapshot: null },
      { id: 'ps-2', week_index: 0, day_of_week: 3, template_snapshot: null },
    ],
  },
  { id: 'p2', name: 'Autre', athlete_id: 'b', start_date: '2026-12-14', duration_weeks: 1, program_sessions: [] },
]

describe('groupWeeklyReviewsResponse + buildWeeklyReviewForClient', () => {
  it('regroupe par athlète et convertit les poids', () => {
    const grouped = groupWeeklyReviewsResponse(RESPONSE)
    const a = grouped.get('a')!
    expect(a.workouts.map((w) => w.id)).toEqual(['w1', 'w0', 'h1'])
    expect(a.weights).toEqual([
      { weight_kg: 80, logged_at: RESPONSE.weight_before[0].logged_at },
      { weight_kg: 79.4, logged_at: RESPONSE.weight_entries[0].logged_at },
    ])
    expect(a.calorieTarget).toBe(2000)
    expect(a.proteinTargetG).toBe(150)
    expect(grouped.has('b')).toBe(false)
  })

  it('produit exactement le bilan de la fiche client sur une semaine de données fixes', () => {
    const data = groupWeeklyReviewsResponse(RESPONSE).get('a')!
    const access = { nutrition: true, bodyMetrics: true }
    const review = buildWeeklyReviewForClient({
      client: { athleteId: 'a', access },
      data,
      programs: PROGRAMS,
      monday: MONDAY,
      now: NOW,
    })
    expect(review.sessions).toMatchObject({ done: 1, planned: 2, plannedDone: 1 })
    expect(review.volumeKg).toBe(550)
    expect(review.volumeDeltaPct).toBe(10)
    // Record : 110 × 5 bat le meilleur de l'historique allégé (105 × 5).
    expect(review.records.map((record) => record.exerciseName)).toEqual(['Squat'])
    expect(review.nutrition).toMatchObject({ shared: true, avgKcal: 2300, kcalDeltaPct: 15, loggedDays: 2 })
    expect(review.weight).toMatchObject({ shared: true, latest: 79.4, delta: -0.6 })

    // Même entrée passée directement au calcul de la fiche : résultat identique.
    expect(review).toEqual(
      buildClientWeeklyReview({
        weekOf: MONDAY,
        workouts: data.workouts,
        planned: [
          { id: 'ps-1', programId: 'p1', dateKey: '2026-12-14', title: 'Séance prescrite', timeLocal: null },
          { id: 'ps-2', programId: 'p1', dateKey: '2026-12-16', title: 'Séance prescrite', timeLocal: null },
        ],
        meals: data.meals,
        weights: data.weights,
        calorieTarget: 2000,
        proteinTargetG: 150,
        access,
        now: NOW,
      }),
    )
  })

  it('respecte l’opt-in même si des données santé sont présentes, et gère un client sans données', () => {
    const data = groupWeeklyReviewsResponse(RESPONSE).get('a')!
    const hidden = buildWeeklyReviewForClient({
      client: { athleteId: 'a', access: { nutrition: false, bodyMetrics: false } },
      data,
      programs: PROGRAMS,
      monday: MONDAY,
      now: NOW,
    })
    expect(hidden.nutrition).toEqual({ shared: false })
    expect(hidden.weight).toEqual({ shared: false })

    const empty = buildWeeklyReviewForClient({
      client: { athleteId: 'b', access: { nutrition: false, bodyMetrics: false } },
      data: undefined,
      programs: PROGRAMS,
      monday: MONDAY,
      now: NOW,
    })
    expect(empty.sessions.done).toBe(0)
    expect(empty.sessions.planned).toBe(0)
  })
})
