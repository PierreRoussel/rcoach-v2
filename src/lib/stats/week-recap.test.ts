import { describe, expect, it } from 'vitest'

import {
  buildWeekNutrition, buildWeekRecords, buildWeekTraining, buildWeekWeight,
  weekAmbiguousExerciseIds, weekRecordDelta,
} from '@/lib/stats/week-recap'
import { resolveRecapWeek, weekStoryLabel } from '@/lib/stats/recap-week'
import { line, workout } from '@/lib/stats/workout-fixture'

const NOW = new Date(2026, 11, 28, 12) // lundi 28 décembre
const at = (y: number, m: number, d: number, h = 18, min = 0) => new Date(y, m - 1, d, h, min).toISOString()
const barbell = { equipment: 'barbell', exercise: { equipment: 'barbell', muscle_group: 'chest' } }
const timed = (start: string, minutes: number, ...lines: ReturnType<typeof line>[]) => ({
  ...workout(start, ...lines), ended_at: new Date(Date.parse(start) + minutes * 60_000).toISOString(),
})

describe('resolveRecapWeek', () => {
  it.each([
    [undefined, '2026-12-28', 0], ['2026-12-27', '2026-12-21', 1], ['2026-12-21', '2026-12-21', 1],
    ['2027-01-04', '2026-12-28', 0], ['2027-01-03', '2026-12-28', 0], ['2026-02-30', '2026-12-28', 0], ['x', '2026-12-28', 0],
    ['2026-12-07', '2026-12-07', 3], ['2026-10-25', '2026-10-19', 10], ['2026-03-29', '2026-03-23', 40],
  ])('%s → %s', (param, start, ago) => {
    const week = resolveRecapWeek(param, NOW)
    expect([week.startKey, week.weeksAgo, week.isCurrent]).toEqual([start, ago, ago === 0])
    expect(week.dayKeys).toHaveLength(7)
    expect(new Set(week.dayKeys).size).toBe(7)
  })
  it('gratuit : 3 semaines passées tiennent toujours dans 28 jours', () => {
    for (let day = 21; day <= 27; day += 1) {
      const now = new Date(2026, 11, day, 0, 0, 1)
      const week = resolveRecapWeek(undefined, now)
      const oldest = new Date(week.start); oldest.setDate(oldest.getDate() - 21)
      const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 28)
      expect(oldest >= cutoff).toBe(true)
    }
  })
  it('libellés', () => {
    expect(weekStoryLabel(resolveRecapWeek('2026-12-21', NOW))).toBe('21 – 27 déc. 2026')
    expect(weekStoryLabel(resolveRecapWeek('2026-12-28', NOW))).toBe('28 déc. 2026 – 3 janv. 2027')
    expect(weekStoryLabel(resolveRecapWeek('2026-11-30', NOW))).toBe('30 nov. – 6 déc. 2026')
  })
})

describe('entraînement', () => {
  const week = resolveRecapWeek('2026-12-21', NOW)
  it('bornes du lundi 0 h au dimanche 23 h 59, échauffement et séance non finie exclus', () => {
    const bench = (kg: number) => line('Bench Press', [[10, kg], { set_type: 'warmup', reps: 10, weight_kg: 40 }], barbell)
    const training = buildWeekTraining([
      timed(at(2026, 12, 20, 23, 59), 60, bench(100)),
      timed(at(2026, 12, 21, 0, 0), 45, bench(60)),
      timed(at(2026, 12, 27, 23, 59), 75, bench(60)),
      timed(at(2026, 12, 28, 0, 0), 60, bench(100)),
      { ...workout(at(2026, 12, 23), bench(100)), ended_at: null },
    ], week)
    expect(training).toMatchObject({ sessions: 2, perDay: [1, 0, 0, 0, 0, 0, 1], durationMinutes: 120, volumeChangePct: 20 })
    expect(training.totals).toMatchObject({ volume: 1200, sets: 2, reps: 20 })
  })
  it('pas de comparaison : semaine en cours, précédente vide, écart de plus de 200 %', () => {
    const w = (d: number, kg: number) => timed(at(2026, 12, d), 60, line('Bench Press', [[10, kg]], barbell))
    expect(buildWeekTraining([w(28, 60), w(22, 50)], resolveRecapWeek(undefined, NOW)).volumeChangePct).toBeNull()
    expect(buildWeekTraining([w(22, 50)], week).volumeChangePct).toBeNull()
    expect(buildWeekTraining([w(22, 100), w(15, 10)], week).volumeChangePct).toBeNull()
    expect(buildWeekTraining([w(22, 80), w(15, 100)], week).volumeChangePct).toBe(-20)
  })
  it('durée absente ou aberrante ignorée', () => {
    expect(buildWeekTraining([workout(at(2026, 12, 22), line('Pull Up', [8]))], week).durationMinutes).toBeNull()
    // Séance ajoutée depuis le calendrier : comptée, sans durée ni volume.
    expect(buildWeekTraining([timed(at(2026, 12, 22), 1)], week)).toMatchObject({
      sessions: 1, durationMinutes: null, topMuscles: [], totals: { volume: 0, sets: 0 },
    })
  })
})

describe('records', () => {
  const week = resolveRecapWeek('2026-12-21', NOW)
  const bench = (d: number, ...sets: [number, number][]) => timed(at(2026, 12, d), 60, line('Bench Press', sets, barbell))
  it('battu deux fois : un seul record, comparé à avant la semaine', () => {
    const hits = buildWeekRecords([bench(24, [5, 85]), bench(22, [5, 82.5])], [bench(10, [5, 80])], week)
    expect(hits).toHaveLength(1)
    expect(hits[0]).toMatchObject({ weightKg: 85, reps: 5, previousBest: 80 })
  })
  it('première fois et volume seul : pas de record', () => {
    expect(buildWeekRecords([bench(22, [5, 80])], [], week)).toEqual([])
    expect(buildWeekRecords([bench(22, [15, 60])], [bench(10, [3, 90])], week)).toEqual([])
  })
  it('barre et haltères séparés, reps au poids du corps', () => {
    const db = timed(at(2026, 12, 22), 60, line('Bench Press', [[5, 90]], { equipment: 'dumbbell' }))
    expect(buildWeekRecords([db], [bench(10, [5, 80])], week)).toEqual([])
    const pull = (d: number, reps: number) => timed(at(2026, 12, d), 60, line('Pull Up', [reps]))
    expect(buildWeekRecords([pull(22, 12)], [pull(10, 10)], week)[0]).toMatchObject({ reps: 12, previousBest: 10, weightKg: null })
  })
})

describe('noms et écarts des records', () => {
  const week = resolveRecapWeek('2026-12-21', NOW)
  const squat = (d: number, equipment: string, kg: number) =>
    timed(at(2026, 12, d), 60, line('Squat', [[5, kg]], { equipment, exercise: { equipment: 'barbell' } }))
  it('équipement seulement si le même exercice est fait avec plusieurs', () => {
    expect(weekAmbiguousExerciseIds([squat(21, 'barbell', 100), squat(23, 'barbell', 100)]).size).toBe(0)
    expect([...weekAmbiguousExerciseIds([squat(21, 'barbell', 100), squat(23, 'dumbbell', 40)])]).toEqual(['Squat'])
  })
  it('écart positif seulement', () => {
    const [better] = buildWeekRecords([squat(22, 'barbell', 102.5)], [squat(10, 'barbell', 100)], week)
    expect(weekRecordDelta(better!)).toBe('+2,5 kg')
    // Plus de reps à charge plus basse : record de 1RM, sans écart de charge à montrer.
    const [lighter] = buildWeekRecords(
      [timed(at(2026, 12, 22), 60, line('Squat', [[10, 95]], barbell))],
      [timed(at(2026, 12, 10), 60, line('Squat', [[1, 100]], barbell))], week,
    )
    expect(weekRecordDelta(lighter!)).toBeNull()
  })
})

describe('repas et poids', () => {
  const meal = (d: string, calories: number, protein_g = 100) => ({ logged_date: d, calories, protein_g })
  it('aujourd’hui compte comme suivi mais pas dans la moyenne ; 0 kcal et futur exclus', () => {
    const now = new Date(2026, 11, 30, 9)
    const week = resolveRecapWeek(undefined, now)
    expect(buildWeekNutrition([meal('2026-12-28', 2000), meal('2026-12-29', 1200), meal('2026-12-29', 1200), meal('2026-12-30', 400), meal('2026-12-31', 900)], week, now))
      .toEqual({ loggedDays: 3, averagedDays: 2, avgKcal: 2200, avgProteinG: 150 })
    expect(buildWeekNutrition([meal('2026-12-28', 0)], week, now)).toEqual({ loggedDays: 0, averagedDays: 0, avgKcal: null, avgProteinG: null })
  })
  it('poids, liste dans n’importe quel ordre', () => {
    const week = resolveRecapWeek('2026-12-21', NOW)
    const w = (d: number, kg: number) => ({ logged_at: at(2026, 12, d, 8), weight_kg: kg })
    expect(buildWeekWeight([w(27, 79.6), w(14, 80.4), w(22, 80)], week)).toEqual({ latestKg: 79.6, deltaKg: -0.8, referenceAt: at(2026, 12, 14, 8) })
    expect(buildWeekWeight([w(22, 80)], week)).toEqual({ latestKg: 80, deltaKg: null, referenceAt: null })
    expect(buildWeekWeight([w(14, 80)], week)).toBeNull()
  })
})
