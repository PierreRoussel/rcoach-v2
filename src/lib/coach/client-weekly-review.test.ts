import { describe, expect, it } from 'vitest'

import { line, workout as buildWorkout } from '@/lib/stats/workout-fixture'
import {
  buildClientWeeklyReview,
  buildWeeklyReviewText,
  isWeeklyReviewEmpty,
  weekOffsetTitle,
  weekRangeLabel,
  weeklyReviewHighlights,
  weekStartFromOffset,
  sessionsSummary,
  weeklyReviewMailto,
  type WeeklyReviewInput,
} from '@/lib/coach/client-weekly-review'
import { dateKey, type InsightWorkout, type PlannedSession } from '@/lib/coach/client-insights'
import { NOT_SHARED_HINT } from '@/lib/coach/data-sharing'

// Dates sans fuseau = heure locale : les tests restent valables quel que soit le TZ de la CI.
const ALL_SHARED = { bodyMetrics: true, nutrition: true }
const NONE_SHARED = { bodyMetrics: false, nutrition: false }

function workout(
  id: string,
  startedAt: string,
  sets: Array<[string, number, number]> = [['Squat', 100, 5]],
  extra: Partial<InsightWorkout> = {},
): InsightWorkout {
  return {
    id,
    started_at: startedAt,
    workout_exercises: sets.map(([name, weight, reps]) => ({
      exercise: { name, muscle_group: 'quadriceps' },
      sets: [
        { weight_kg: 20, reps: 10, set_type: 'warmup' },
        { weight_kg: weight, reps, set_type: 'normal', rpe: 8 },
      ],
    })),
    ...extra,
  }
}

function planned(id: string, key: string): PlannedSession {
  return { id, programId: 'p1', dateKey: key, title: 'Séance', timeLocal: null }
}

function build(partial: Partial<WeeklyReviewInput>) {
  return buildClientWeeklyReview({
    weekOf: new Date('2026-12-16T12:00:00'),
    workouts: [],
    planned: [],
    meals: [],
    weights: [],
    calorieTarget: null,
    access: ALL_SHARED,
    now: new Date('2026-12-18T12:00:00'),
    ...partial,
  })
}

describe('buildClientWeeklyReview', () => {
  it('semaine vide : zéros, aucune variation ni record, aucune donnée santé', () => {
    const review = build({})
    expect(review.weekStartKey).toBe('2026-12-14')
    expect(review.weekEndKey).toBe('2026-12-20')
    expect(review.isCurrentWeek).toBe(true)
    expect(review.sessions).toEqual({ done: 0, planned: 0, plannedDone: 0, upcoming: 0, prescribed: 0 })
    expect(review.volumeKg).toBe(0)
    expect(review.volumeDeltaPct).toBeNull()
    expect(review.activeDays).toBe(0)
    expect(review.avgRpe).toBeNull()
    expect(review.heartRate.avgBpm).toBeNull()
    expect(review.records).toEqual([])
    expect(review.nutrition).toMatchObject({ shared: true, loggedDays: 0, avgKcal: null })
    expect(review.weight).toMatchObject({ shared: true, latest: null, delta: null })
    const text = buildWeeklyReviewText(review, 'Léa Martin')
    expect(text).toContain('0 séance réalisée (aucune séance planifiée)')
    expect(text).toContain('Records : aucun cette semaine')
    expect(text).toContain('Aucun repas saisi cette semaine')
    expect(text).toContain('Aucune pesée cette semaine')
  })

  it('séances, régularité, volume et variation vs semaine précédente', () => {
    const review = build({
      workouts: [
        workout('w1', '2026-12-14T18:00:00', [['Squat', 100, 5]], {
          program_session_id: 'ps1',
          heart_rate: { avg_bpm: 120, max_bpm: 160 },
        }),
        workout('w2', '2026-12-16T07:00:00', [['Squat', 100, 5]], { coach_prescription_id: 'pr1' }),
        workout('w3', '2026-12-16T19:00:00', [['Squat', 100, 5]]),
        // Semaine précédente : 1 000 kg.
        workout('w0', '2026-12-09T18:00:00', [['Squat', 100, 10]]),
      ],
      planned: [planned('ps1', '2026-12-14'), planned('ps2', '2026-12-17'), planned('ps3', '2026-12-19')],
    })
    expect(review.sessions.done).toBe(3)
    expect(review.sessions.planned).toBe(3)
    // ps1 lié, ps2 rattrapé à ±1 jour (séance libre du 16), ps3 à venir.
    expect(review.sessions.plannedDone).toBe(2)
    expect(review.sessions.upcoming).toBe(1)
    expect(review.sessions.prescribed).toBe(1)
    expect(review.activeDays).toBe(2)
    expect(review.volumeKg).toBe(1500)
    expect(review.previousVolumeKg).toBe(1000)
    expect(review.volumeDeltaPct).toBe(50)
    expect(review.avgRpe).toBe(8)
    expect(review.heartRate).toMatchObject({ avgBpm: 120, maxBpm: 160, measuredCount: 1 })
  })

  it('records : 1RM estimé supérieur à l’historique, première fois exclue', () => {
    const review = build({
      workouts: [
        workout('old', '2026-11-20T18:00:00', [
          ['Squat', 100, 5],
          ['Développé couché', 80, 5],
        ]),
        workout('new', '2026-12-15T18:00:00', [
          ['Squat', 110, 5],
          ['Développé couché', 75, 5],
          ['Soulevé de terre', 140, 3],
        ]),
      ],
    })
    expect(review.records).toHaveLength(1)
    expect(review.records[0]).toMatchObject({ exerciseName: 'Squat', weightKg: 110, reps: 5 })
    expect(review.records[0].oneRmKg).toBeCloseTo(128.3, 1)
    expect(buildWeeklyReviewText(review, 'Léa')).toContain('Squat : 110 kg × 5')
  })

  it('opt-in absent : nutrition et poids « non partagé », données ignorées', () => {
    const review = build({
      access: NONE_SHARED,
      meals: [{ logged_date: '2026-12-15', calories: 2000, protein_g: 150 }],
      weights: [{ weight_kg: 80, logged_at: '2026-12-15T08:00:00' }],
      calorieTarget: 2200,
    })
    expect(review.nutrition).toEqual({ shared: false })
    expect(review.weight).toEqual({ shared: false })
    const text = buildWeeklyReviewText(review, 'Léa')
    expect(text).toContain(`Nutrition : ${NOT_SHARED_HINT}`)
    expect(text).toContain(`Poids : ${NOT_SHARED_HINT}`)
    expect(text).not.toContain('2000')
    expect(text).not.toContain('80 kg')
  })

  it('nutrition partagée : moyennes sur les jours saisis vs objectifs', () => {
    const review = build({
      meals: [
        { logged_date: '2026-12-14', calories: 1000, protein_g: 60 },
        { logged_date: '2026-12-14', calories: 1000, protein_g: 60 },
        { logged_date: '2026-12-15', calories: 2400, protein_g: 150 },
        // Jour à 0 kcal = non rempli ; repas hors semaine ignoré.
        { logged_date: '2026-12-16', calories: 0, protein_g: 0 },
        { logged_date: '2026-12-21', calories: 5000, protein_g: 300 },
      ],
      calorieTarget: 2000,
      proteinTargetG: 140,
    })
    expect(review.nutrition).toEqual({
      shared: true,
      loggedDays: 2,
      avgKcal: 2200,
      kcalTarget: 2000,
      kcalDeltaPct: 10,
      avgProteinG: 135,
      proteinTargetG: 140,
    })
    expect(buildWeeklyReviewText(review, 'Léa')).toContain('protéines 135 g/j (objectif 140 g)')
  })

  it('poids partagé : dernière pesée vs dernière pesée avant la semaine', () => {
    const review = build({
      weights: [
        { weight_kg: 81, logged_at: '2026-12-10T08:00:00' },
        { weight_kg: 80.6, logged_at: '2026-12-15T08:00:00' },
        { weight_kg: 80.2, logged_at: '2026-12-18T08:00:00' },
      ],
    })
    expect(review.weight).toEqual({ shared: true, latest: 80.2, reference: 81, delta: -0.8, entries: 2 })
    expect(buildWeeklyReviewText(review, 'Léa')).toContain('80,2 kg (−0,8 kg)')
  })
})

describe('semaines et changement d’heure', () => {
  it('passage à l’heure d’hiver (25 oct. 2026) : semaine du 19 au 25, bornes au jour local', () => {
    const review = build({
      weekOf: new Date('2026-10-25T12:00:00'),
      now: new Date('2026-10-28T12:00:00'),
      workouts: [
        workout('sun-late', '2026-10-25T23:30:00'),
        workout('mon-early', '2026-10-19T00:15:00'),
        workout('next-mon', '2026-10-26T00:30:00'),
        workout('prev-sun', '2026-10-18T23:45:00'),
      ],
    })
    expect(review.weekStartKey).toBe('2026-10-19')
    expect(review.weekEndKey).toBe('2026-10-25')
    expect(review.isCurrentWeek).toBe(false)
    expect(review.sessions.done).toBe(2)
    expect(review.activeDays).toBe(2)
    expect(review.previousVolumeKg).toBe(500)
  })

  it('passage à l’heure d’été (29 mars 2026) : navigation par semaines sans dérive', () => {
    const now = new Date('2026-04-01T09:00:00')
    expect(dateKey(weekStartFromOffset(now, 0))).toBe('2026-03-30')
    expect(dateKey(weekStartFromOffset(now, -1))).toBe('2026-03-23')
    expect(dateKey(weekStartFromOffset(now, -2))).toBe('2026-03-16')
    const review = build({ weekOf: weekStartFromOffset(now, -1), now })
    expect(review.weekEndKey).toBe('2026-03-29')
  })

  it('libellé de semaine à cheval sur deux mois et deux années', () => {
    expect(weekRangeLabel(new Date('2026-12-14T00:00:00'))).toBe('du 14 au 20 déc. 2026')
    expect(weekRangeLabel(new Date('2026-11-30T00:00:00'))).toBe('du 30 nov. au 6 déc. 2026')
    expect(weekRangeLabel(new Date('2026-12-28T00:00:00'))).toBe('du 28 déc. 2026 au 3 janv. 2027')
  })
})

describe('sessionsSummary', () => {
  it('accorde « prévue faite » au singulier pour une seule séance planifiée', () => {
    const review = build({ planned: [planned('s1', '2026-12-15')] })
    expect(sessionsSummary(review)).toBe('0 séance réalisée · 0 / 1 prévue faite')
  })

  it('garde le pluriel à partir de deux séances planifiées', () => {
    const review = build({ planned: [planned('s1', '2026-12-15'), planned('s2', '2026-12-17')] })
    expect(sessionsSummary(review)).toBe('0 séance réalisée · 0 / 2 prévues faites')
  })
})

describe('weeklyReviewMailto', () => {
  it('prérédige un email avec le bilan encodé', () => {
    const review = build({})
    const href = weeklyReviewMailto(' lea@example.com ', 'Léa Martin', review)
    expect(href.startsWith('mailto:lea@example.com?subject=')).toBe(true)
    const body = decodeURIComponent(href.split('&body=')[1])
    expect(body.startsWith('Bonjour Léa,')).toBe(true)
    expect(body).toContain('Bilan de la semaine du 14 au 20 déc. 2026 — Léa Martin')
  })
})

describe('weekOffsetTitle', () => {
  it('nomme la semaine relativement à la semaine en cours', () => {
    expect(weekOffsetTitle(0)).toBe('Cette semaine')
    expect(weekOffsetTitle(-1)).toBe('Semaine dernière')
    expect(weekOffsetTitle(-3)).toBe('Il y a 3 semaines')
  })
})

describe('isWeeklyReviewEmpty', () => {
  it('vide sans séance, repas ni pesée ; non vide dès une séance prévue', () => {
    expect(isWeeklyReviewEmpty(build({}))).toBe(true)
    expect(isWeeklyReviewEmpty(build({ planned: [planned('s1', '2026-12-15')] }))).toBe(false)
    expect(isWeeklyReviewEmpty(build({ meals: [{ logged_date: '2026-12-15', calories: 1800 }] }))).toBe(false)
  })

  it('ignore les données santé non partagées', () => {
    const review = build({
      access: NONE_SHARED,
      meals: [{ logged_date: '2026-12-15', calories: 1800 }],
      weights: [{ weight_kg: 80, logged_at: '2026-12-15T08:00:00' }],
    })
    expect(isWeeklyReviewEmpty(review)).toBe(true)
  })
})

describe('weeklyReviewHighlights', () => {
  it('résume la semaine en valeurs courtes', () => {
    const review = build({
      workouts: [
        workout('prev', '2026-12-08T18:00:00', [['Squat', 100, 5]]),
        workout('now', '2026-12-15T18:00:00', [['Squat', 110, 5]]),
      ],
      planned: [planned('s1', '2026-12-15'), planned('s2', '2026-12-19')],
      meals: [{ logged_date: '2026-12-15', calories: 2300, protein_g: 150 }],
      calorieTarget: 2000,
      weights: [
        { weight_kg: 80, logged_at: '2026-12-10T08:00:00' },
        { weight_kg: 79.5, logged_at: '2026-12-16T08:00:00' },
      ],
    })
    const highlights = weeklyReviewHighlights(review)
    expect(highlights.sessions).toEqual({ value: '1 séance', hint: '1 / 2 prévues faites, 1 à venir' })
    expect(highlights.volume).toEqual({ value: '550 kg', hint: '+10 % vs semaine précédente' })
    expect(highlights.nutrition).toEqual({ value: '2\u202f300 kcal/j', hint: '+15 % vs objectif · 1 jour saisi' })
    expect(highlights.weight).toEqual({ value: '79,5 kg', hint: '−0,5 kg' })
    expect(highlights.records).toEqual({ value: '1 record', hint: 'Squat' })
  })

  it('signale les données non partagées et les semaines sans saisie', () => {
    const hidden = weeklyReviewHighlights(build({ access: NONE_SHARED }))
    expect(hidden.nutrition).toEqual({ value: 'Non partagée', hint: null })
    expect(hidden.weight).toEqual({ value: 'Non partagé', hint: null })
    const empty = weeklyReviewHighlights(build({}))
    expect(empty.sessions).toEqual({ value: '0 séance', hint: 'Aucune séance planifiée' })
    expect(empty.volume.hint).toBeNull()
    expect(empty.nutrition.value).toBe('Aucun repas saisi')
    expect(empty.weight.value).toBe('Aucune pesée')
    expect(empty.records).toEqual({ value: 'Aucun', hint: null })
  })
})

describe('records au poids du corps', () => {
  const recordsOf = (old: ReturnType<typeof line>, current: ReturnType<typeof line>) =>
    build({
      workouts: [
        buildWorkout('2026-11-20T18:00:00Z', old),
        buildWorkout('2026-12-15T18:00:00Z', current),
      ],
    })

  it('signale un progrès en reps', () => {
    const review = recordsOf(line('Pull Up', [12]), line('Pull Up', [14]))
    expect(review.records).toEqual([
      { exerciseName: 'Pull Up', weightKg: null, reps: 14, isAddedLoad: false, oneRmKg: null },
    ])
    expect(buildWeeklyReviewText(review, 'Léa')).toContain('Pull Up : 14 reps')
  })

  it('lest : charge ajoutée puis reps, sans 1RM ni max de reps qui révélerait le poids', () => {
    const review = recordsOf(line('Pull Up', [[5, 20]]), line('Pull Up', [[3, 25]]))
    expect(review.records).toMatchObject([{ weightKg: 25, reps: 3, oneRmKg: null }])
    const text = buildWeeklyReviewText(review, 'Léa')
    expect(text).toContain('Pull Up : 3 × +25 kg')
    expect(text).not.toContain('1RM')
    expect(recordsOf(line('Pull Up', [[5, 20]]), line('Pull Up', [[5, 20]])).records).toEqual([])
  })
})
