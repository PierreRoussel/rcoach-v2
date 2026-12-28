/**
 * Indicateurs de pilotage d'un client (fiche client + dashboard coach).
 * Fonctions pures : tout est calculé à partir des séances réalisées, des séances
 * planifiées dans les programmes du coach, des repas saisis et des pesées.
 */
import {
  addDays,
  differenceInCalendarDays,
  format,
  startOfWeek,
  subDays,
} from 'date-fns'

import { scheduledDateForSession } from '@/lib/coach/program-builder'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { getWeightedMuscles, readExerciseMuscles, roundWeightedSets } from '@/lib/stats/muscle-weights'
import { countLabel, pluralWord } from '@/lib/i18n/plural'

// ---------------------------------------------------------------------------
// Types d'entrée
// ---------------------------------------------------------------------------

export type InsightSet = {
  weight_kg: number | null
  reps: number | null
  set_type: string
  rpe?: number | null
}

export type InsightWorkout = {
  id: string
  title?: string | null
  started_at: string
  ended_at?: string | null
  program_session_id?: string | null
  coach_prescription_id?: string | null
  coach_prescription?: { id: string; title: string } | null
  heart_rate?: { avg_bpm: number | null; max_bpm: number | null } | null
  workout_exercises: Array<{
    equipment?: string | null
    tracking_mode?: string | null
    exercise?: {
      name: string
      muscle_group: string | null
      secondary_muscle_groups?: string[] | null
      equipment?: string | null
      is_public?: boolean
      forked_from?: { name: string; is_public: boolean } | null
    } | null
    sets: InsightSet[]
  }>
}

export type InsightMeal = {
  logged_date: string
  calories?: number | null
  protein_g?: number | null
  carbs_g?: number | null
  fat_g?: number | null
}

export type InsightWeight = { weight_kg: number; logged_at: string }

export type InsightProgram = {
  id: string
  name: string
  start_date?: string | null
  duration_weeks?: number | null
  status?: string | null
  is_template?: boolean
  program_sessions?: Array<{
    id: string
    week_index: number
    day_of_week: number
    template_snapshot?: unknown
    time_local?: string | null
  }>
}

export type PlannedSession = {
  id: string
  programId: string
  dateKey: string
  title: string
  timeLocal: string | null
}

// ---------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------

export function dateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

function workoutDateKey(workout: InsightWorkout): string {
  return dateKey(new Date(workout.started_at))
}

function mondayOf(date: Date): Date {
  return startOfWeek(date, { weekStartsOn: 1 })
}

export function workoutVolume(workout: InsightWorkout): number {
  let volume = 0
  for (const exercise of workout.workout_exercises) {
    for (const set of exercise.sets) {
      if (set.set_type === 'warmup') continue
      if (set.weight_kg != null && set.reps != null) volume += set.weight_kg * set.reps
    }
  }
  return volume
}

export function workoutAverageRpe(workout: InsightWorkout): number | null {
  const values: number[] = []
  for (const exercise of workout.workout_exercises) {
    for (const set of exercise.sets) {
      if (set.set_type === 'warmup') continue
      if (set.rpe != null && set.rpe > 0) values.push(set.rpe)
    }
  }
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function average(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function inWindow(date: Date, from: Date, to: Date) {
  return date >= from && date <= to
}

// ---------------------------------------------------------------------------
// Programme
// ---------------------------------------------------------------------------

export function programEndDate(program: InsightProgram): Date | null {
  if (!program.start_date || !program.duration_weeks) return null
  const start = scheduledDateForSession(program.start_date, 0, 0)
  return start ? addDays(start, program.duration_weeks * 7 - 1) : null
}

/** Programme qui couvre aujourd'hui, sinon le prochain, sinon le plus récent. */
export function pickCurrentProgram(
  programs: InsightProgram[],
  now = new Date(),
): InsightProgram | null {
  const assigned = programs.filter((program) => !program.is_template && program.start_date)
  if (assigned.length === 0) return null
  const today = dateKey(now)

  const withRange = assigned.map((program) => {
    const start = scheduledDateForSession(program.start_date, 0, 0)
    const end = programEndDate(program)
    return {
      program,
      startKey: start ? dateKey(start) : program.start_date!,
      endKey: end ? dateKey(end) : null,
    }
  })

  const current = withRange.find(
    (entry) => entry.startKey <= today && (entry.endKey == null || entry.endKey >= today),
  )
  if (current) return current.program

  const upcoming = withRange
    .filter((entry) => entry.startKey > today)
    .sort((a, b) => a.startKey.localeCompare(b.startKey))[0]
  if (upcoming) return upcoming.program

  return withRange.sort((a, b) => b.startKey.localeCompare(a.startKey))[0]?.program ?? null
}

export function plannedSessionsFromPrograms(programs: InsightProgram[]): PlannedSession[] {
  const planned: PlannedSession[] = []
  for (const program of programs) {
    if (program.is_template) continue
    for (const session of program.program_sessions ?? []) {
      const date = scheduledDateForSession(
        program.start_date,
        session.week_index,
        session.day_of_week,
      )
      if (!date) continue
      const snapshot = parseProgramTemplateSnapshot(session.template_snapshot)
      planned.push({
        id: session.id,
        programId: program.id,
        dateKey: dateKey(date),
        title: snapshot?.name ?? 'Séance prescrite',
        timeLocal: session.time_local?.slice(0, 5) ?? null,
      })
    }
  }
  return planned.sort((a, b) => a.dateKey.localeCompare(b.dateKey))
}

// ---------------------------------------------------------------------------
// Assiduité
// ---------------------------------------------------------------------------

/**
 * Séance planifiée → séance réalisée : lien direct, ou séance libre le jour même (±1 jour).
 * Chaque séance libre ne compte que pour une seule séance planifiée.
 */
export function pairPlannedSessions(
  planned: PlannedSession[],
  workouts: InsightWorkout[],
): Map<string, InsightWorkout> {
  const pairs = new Map<string, InsightWorkout>()
  const linked = new Map<string, InsightWorkout>()
  const freeByDay = new Map<string, InsightWorkout[]>()
  for (const workout of workouts) {
    if (workout.program_session_id) {
      if (!linked.has(workout.program_session_id)) linked.set(workout.program_session_id, workout)
      continue
    }
    const key = workoutDateKey(workout)
    freeByDay.set(key, [...(freeByDay.get(key) ?? []), workout])
  }
  for (const session of planned) {
    const direct = linked.get(session.id)
    if (direct) {
      pairs.set(session.id, direct)
      continue
    }
    // Tolérance ±1 jour : un client qui décale sa séance d'un jour l'a quand même faite.
    const base = new Date(`${session.dateKey}T12:00:00`)
    for (const offset of [0, -1, 1]) {
      const free = freeByDay.get(dateKey(addDays(base, offset)))?.shift()
      if (free) {
        pairs.set(session.id, free)
        break
      }
    }
  }
  return pairs
}

/** Identifiants des séances planifiées considérées comme réalisées. */
export function matchPlannedSessions(
  planned: PlannedSession[],
  workouts: InsightWorkout[],
): Set<string> {
  return new Set(pairPlannedSessions(planned, workouts).keys())
}

export type AdherenceSummary = {
  planned: number
  done: number
  /** 0-100, null si rien n'était planifié. */
  rate: number | null
}

export function computeAdherence(
  planned: PlannedSession[],
  workouts: InsightWorkout[],
  now = new Date(),
  days = 28,
): AdherenceSummary {
  const today = dateKey(now)
  const from = dateKey(subDays(now, days - 1))
  const due = planned.filter((session) => session.dateKey >= from && session.dateKey <= today)
  const done = matchPlannedSessions(due, workouts)
  return {
    planned: due.length,
    done: done.size,
    rate: due.length > 0 ? Math.round((done.size / due.length) * 100) : null,
  }
}

export type WeeklyAttendance = {
  weekStart: string
  label: string
  done: number
  planned: number
  avgRpe: number | null
  volume: number
}

export function buildWeeklyAttendance(
  workouts: InsightWorkout[],
  planned: PlannedSession[],
  now = new Date(),
  weeks = 12,
): WeeklyAttendance[] {
  const currentMonday = mondayOf(now)
  const rows: WeeklyAttendance[] = []
  for (let index = weeks - 1; index >= 0; index -= 1) {
    const start = addDays(currentMonday, -index * 7)
    const startKey = dateKey(start)
    const endKey = dateKey(addDays(start, 6))
    const weekWorkouts = workouts.filter((workout) => {
      const key = workoutDateKey(workout)
      return key >= startKey && key <= endKey
    })
    const rpes = weekWorkouts
      .map(workoutAverageRpe)
      .filter((value): value is number => value != null)
    rows.push({
      weekStart: startKey,
      label: format(start, 'dd/MM'),
      done: weekWorkouts.length,
      planned: planned.filter((s) => s.dateKey >= startKey && s.dateKey <= endKey).length,
      avgRpe: average(rpes),
      volume: weekWorkouts.reduce((sum, workout) => sum + workoutVolume(workout), 0),
    })
  }
  return rows
}

// ---------------------------------------------------------------------------
// Habitudes : jour × créneau
// ---------------------------------------------------------------------------

export const TIME_SLOTS = ['Matin', 'Midi', 'Après-midi', 'Soir'] as const
export type TimeSlot = (typeof TIME_SLOTS)[number]

export function timeSlotOf(date: Date): number {
  const hour = date.getHours()
  if (hour < 11) return 0
  if (hour < 14) return 1
  if (hour < 18) return 2
  return 3
}

export type HabitGrid = {
  /** counts[slot][weekday] — weekday 0 = lundi. */
  counts: number[][]
  max: number
  favoriteDay: number | null
  favoriteSlot: number | null
  total: number
}

export function buildHabitGrid(workouts: InsightWorkout[], now = new Date(), days = 84): HabitGrid {
  const counts = TIME_SLOTS.map(() => Array.from({ length: 7 }, () => 0))
  const from = subDays(now, days)
  let total = 0
  for (const workout of workouts) {
    const date = new Date(workout.started_at)
    if (!inWindow(date, from, now)) continue
    const weekday = (date.getDay() + 6) % 7
    counts[timeSlotOf(date)][weekday] += 1
    total += 1
  }
  const dayTotals = Array.from({ length: 7 }, (_, d) => counts.reduce((s, row) => s + row[d], 0))
  const slotTotals = counts.map((row) => row.reduce((s, v) => s + v, 0))
  const max = Math.max(0, ...counts.flat())
  const argmax = (values: number[]) =>
    values.some((v) => v > 0) ? values.indexOf(Math.max(...values)) : null
  return {
    counts,
    max,
    favoriteDay: argmax(dayTotals),
    favoriteSlot: argmax(slotTotals),
    total,
  }
}

// ---------------------------------------------------------------------------
// Diète
// ---------------------------------------------------------------------------

export type DietDay = { dateKey: string; kcal: number; logged: boolean }

export type DietSummary = {
  days: DietDay[]
  loggedDays: number
  avgKcal: number | null
  target: number | null
  /** Écart moyen à la cible en % (jours saisis), null si pas de cible. */
  targetDeltaPct: number | null
  macros: { protein: number; carbs: number; fat: number } | null
  lastLoggedDate: string | null
}

export function buildDietSummary(
  meals: InsightMeal[],
  target: number | null,
  now = new Date(),
  days = 28,
): DietSummary {
  const byDay = new Map<string, number>()
  let protein = 0
  let carbs = 0
  let fat = 0
  const from = dateKey(subDays(now, days - 1))
  const today = dateKey(now)
  let lastLoggedDate: string | null = null
  for (const meal of meals) {
    if (!lastLoggedDate || meal.logged_date > lastLoggedDate) lastLoggedDate = meal.logged_date
    if (meal.logged_date < from || meal.logged_date > today) continue
    byDay.set(meal.logged_date, (byDay.get(meal.logged_date) ?? 0) + (meal.calories ?? 0))
    protein += meal.protein_g ?? 0
    carbs += meal.carbs_g ?? 0
    fat += meal.fat_g ?? 0
  }
  const series: DietDay[] = []
  for (let index = days - 1; index >= 0; index -= 1) {
    const key = dateKey(subDays(now, index))
    const kcal = Math.round(byDay.get(key) ?? 0)
    // Un jour à 0 kcal est un jour non rempli, pas un jeûne : exclu des moyennes.
    series.push({ dateKey: key, kcal, logged: kcal > 0 })
  }
  const loggedValues = series.filter((day) => day.logged).map((day) => day.kcal)
  const avgKcal = average(loggedValues)
  const macroKcal = protein * 4 + carbs * 4 + fat * 9
  return {
    days: series,
    loggedDays: loggedValues.length,
    avgKcal: avgKcal == null ? null : Math.round(avgKcal),
    target,
    targetDeltaPct:
      avgKcal != null && target ? Math.round(((avgKcal - target) / target) * 100) : null,
    macros:
      macroKcal > 0
        ? {
            protein: Math.round(((protein * 4) / macroKcal) * 100),
            carbs: Math.round(((carbs * 4) / macroKcal) * 100),
            fat: Math.round(((fat * 9) / macroKcal) * 100),
          }
        : null,
    lastLoggedDate,
  }
}

// ---------------------------------------------------------------------------
// Poids
// ---------------------------------------------------------------------------

export type WeightTrend = {
  points: InsightWeight[]
  latest: number | null
  /** Variation sur la période (kg). */
  delta: number | null
}

export function buildWeightTrend(entries: InsightWeight[], now = new Date(), days = 90): WeightTrend {
  const from = subDays(now, days)
  const points = entries
    .filter((entry) => new Date(entry.logged_at) >= from)
    .sort((a, b) => a.logged_at.localeCompare(b.logged_at))
  const latest = points.at(-1)?.weight_kg ?? null
  const first = points[0]?.weight_kg ?? null
  return {
    points,
    latest,
    delta: latest != null && first != null && points.length > 1 ? latest - first : null,
  }
}

// ---------------------------------------------------------------------------
// Décrochage
// ---------------------------------------------------------------------------

export type RiskLevel = 'ok' | 'watch' | 'risk'

export type RiskSignal = {
  id: 'inactivity' | 'frequency' | 'missed' | 'rpe' | 'diet'
  label: string
  detail: string
  points: number
}

export type EngagementRisk = {
  score: number
  level: RiskLevel
  signals: RiskSignal[]
  daysSinceLastWorkout: number | null
  sessionsPerWeekRecent: number
  sessionsPerWeekBaseline: number | null
}

/** Un client sans séance n'est pas signalé pendant ses 14 premiers jours. */
export const NEW_CLIENT_GRACE_DAYS = 14

export const RISK_THRESHOLDS = { watch: 25, risk: 50 } as const

export function riskLevelOf(score: number): RiskLevel {
  if (score >= RISK_THRESHOLDS.risk) return 'risk'
  if (score >= RISK_THRESHOLDS.watch) return 'watch'
  return 'ok'
}

export const RISK_LABELS: Record<RiskLevel, string> = {
  ok: 'Engagé',
  watch: 'À surveiller',
  risk: 'Décroche',
}

/**
 * Score de décrochage 0-100 (plus c'est haut, plus le client décroche).
 * Fenêtre récente : 14 jours. Référence : les 6 semaines précédentes.
 */
export function computeEngagementRisk(input: {
  workouts: InsightWorkout[]
  planned?: PlannedSession[]
  mealDates?: string[]
  /** Début du suivi (date d'ajout du client) : période de grâce si aucune séance. */
  clientSince?: string | null
  now?: Date
}): EngagementRisk {
  const now = input.now ?? new Date()
  const planned = input.planned ?? []
  const signals: RiskSignal[] = []

  const sorted = [...input.workouts].sort((a, b) => b.started_at.localeCompare(a.started_at))
  const last = sorted[0]
  const daysSinceLastWorkout = last
    ? differenceInCalendarDays(now, new Date(last.started_at))
    : null

  // 1. Inactivité
  const daysAsClient = input.clientSince
    ? differenceInCalendarDays(now, new Date(input.clientSince))
    : null
  const inGracePeriod =
    daysSinceLastWorkout == null && daysAsClient != null && daysAsClient < NEW_CLIENT_GRACE_DAYS
  if (daysSinceLastWorkout == null && !inGracePeriod) {
    signals.push({
      id: 'inactivity',
      label: 'Aucune séance',
      detail: 'Aucune séance enregistrée',
      points: 40,
    })
  } else if (daysSinceLastWorkout != null && daysSinceLastWorkout > 14) {
    signals.push({
      id: 'inactivity',
      label: 'Inactif',
      detail: `Dernière séance il y a ${daysSinceLastWorkout} jours`,
      points: 50,
    })
  } else if (daysSinceLastWorkout != null && daysSinceLastWorkout > 7) {
    signals.push({
      id: 'inactivity',
      label: 'Inactif',
      detail: `Dernière séance il y a ${daysSinceLastWorkout} jours`,
      points: 25,
    })
  }

  // 2. Fréquence en baisse
  const recentFrom = subDays(now, 14)
  const baselineFrom = subDays(now, 56)
  const recent = sorted.filter((w) => new Date(w.started_at) > recentFrom)
  const baseline = sorted.filter((w) => {
    const date = new Date(w.started_at)
    return date > baselineFrom && date <= recentFrom
  })
  const sessionsPerWeekRecent = recent.length / 2
  const sessionsPerWeekBaseline = baseline.length > 0 ? baseline.length / 6 : null
  if (
    sessionsPerWeekBaseline != null &&
    sessionsPerWeekBaseline >= 1 &&
    sessionsPerWeekRecent < sessionsPerWeekBaseline * 0.6
  ) {
    const drop = Math.round((1 - sessionsPerWeekRecent / sessionsPerWeekBaseline) * 100)
    signals.push({
      id: 'frequency',
      label: 'Fréquence en baisse',
      detail: `${formatPerWeek(sessionsPerWeekRecent)} séance/sem. contre ${formatPerWeek(sessionsPerWeekBaseline)} avant (−${drop} %)`,
      points: 20,
    })
  }

  // 3. Séances prévues manquées
  const adherence = computeAdherence(planned, input.workouts, subDays(now, 1), 14)
  if (adherence.planned >= 2 && adherence.rate != null && adherence.rate < 60) {
    signals.push({
      id: 'missed',
      label: 'Séances manquées',
      detail: `${adherence.planned - adherence.done} sur ${countLabel(adherence.planned, 'séance prévue', 'séances prévues')} ${pluralWord(adherence.planned - adherence.done, 'non faite', 'non faites')} en 14 jours`,
      points: adherence.rate < 30 ? 30 : 20,
    })
  }

  // 4. Effort perçu en chute
  const recentRpe = average(recent.map(workoutAverageRpe).filter((v): v is number => v != null))
  const baselineRpe = average(baseline.map(workoutAverageRpe).filter((v): v is number => v != null))
  if (recentRpe != null && baselineRpe != null && baselineRpe - recentRpe >= 1) {
    signals.push({
      id: 'rpe',
      label: 'Effort en baisse',
      detail: `RPE moyen ${recentRpe.toFixed(1)} contre ${baselineRpe.toFixed(1)} avant`,
      points: 10,
    })
  }

  // 5. Diète plus saisie (seulement pour les clients qui la suivaient)
  const mealDates = input.mealDates ?? []
  if (mealDates.length > 0) {
    const weekAgo = dateKey(subDays(now, 6))
    const monthAgo = dateKey(subDays(now, 35))
    const recentLogs = mealDates.filter((d) => d >= weekAgo).length
    const olderLogs = mealDates.filter((d) => d >= monthAgo && d < weekAgo).length
    if (recentLogs === 0 && olderLogs > 0) {
      const lastDate = [...mealDates].sort().at(-1)!
      const days = differenceInCalendarDays(now, new Date(`${lastDate}T12:00:00`))
      signals.push({
        id: 'diet',
        label: 'Diète non saisie',
        detail: `Aucun repas saisi depuis ${days} jours`,
        points: 15,
      })
    }
  }

  const score = Math.min(100, signals.reduce((sum, signal) => sum + signal.points, 0))
  return {
    score,
    level: riskLevelOf(score),
    signals: signals.sort((a, b) => b.points - a.points),
    daysSinceLastWorkout,
    sessionsPerWeekRecent,
    sessionsPerWeekBaseline,
  }
}

function formatPerWeek(value: number) {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
}

// ---------------------------------------------------------------------------
// Calendrier
// ---------------------------------------------------------------------------

export type CalendarDayStatus = 'done' | 'missed' | 'planned' | 'extra' | 'empty'

export type CalendarDay = {
  dateKey: string
  inMonth: boolean
  isToday: boolean
  status: CalendarDayStatus
  planned: PlannedSession[]
  workouts: InsightWorkout[]
}

/** Grille lundi→dimanche couvrant le mois de `month`. */
export function buildMonthCalendar(
  month: Date,
  planned: PlannedSession[],
  workouts: InsightWorkout[],
  now = new Date(),
): CalendarDay[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const gridStart = mondayOf(first)
  const gridEnd = addDays(mondayOf(last), 6)
  const today = dateKey(now)
  const done = matchPlannedSessions(planned, workouts)

  const plannedByDay = new Map<string, PlannedSession[]>()
  for (const session of planned) {
    plannedByDay.set(session.dateKey, [...(plannedByDay.get(session.dateKey) ?? []), session])
  }
  const workoutsByDay = new Map<string, InsightWorkout[]>()
  for (const workout of workouts) {
    const key = workoutDateKey(workout)
    workoutsByDay.set(key, [...(workoutsByDay.get(key) ?? []), workout])
  }

  const days: CalendarDay[] = []
  for (let cursor = gridStart; cursor <= gridEnd; cursor = addDays(cursor, 1)) {
    const key = dateKey(cursor)
    const dayPlanned = plannedByDay.get(key) ?? []
    const dayWorkouts = workoutsByDay.get(key) ?? []
    let status: CalendarDayStatus = 'empty'
    if (dayPlanned.length > 0) {
      if (dayPlanned.every((session) => done.has(session.id))) status = 'done'
      else if (key < today) status = 'missed'
      else status = 'planned'
    } else if (dayWorkouts.length > 0) {
      status = 'extra'
    }
    days.push({
      dateKey: key,
      inMonth: cursor.getMonth() === month.getMonth(),
      isToday: key === today,
      status,
      planned: dayPlanned,
      workouts: dayWorkouts,
    })
  }
  return days
}

// ---------------------------------------------------------------------------
// Groupes musculaires
// ---------------------------------------------------------------------------

export function muscleSetShare(
  workouts: InsightWorkout[],
  now = new Date(),
  days = 28,
): Array<{ muscle: string; sets: number; pct: number }> {
  const from = subDays(now, days)
  const counts = new Map<string, number>()
  for (const workout of workouts) {
    if (new Date(workout.started_at) < from) continue
    for (const exercise of workout.workout_exercises) {
      const sets = exercise.sets.filter((set) => set.set_type !== 'warmup').length
      if (sets <= 0) continue
      for (const { muscle, weight } of getWeightedMuscles(readExerciseMuscles(exercise.exercise))) {
        counts.set(muscle, (counts.get(muscle) ?? 0) + sets * weight)
      }
    }
  }
  const max = Math.max(0, ...counts.values())
  return [...counts.entries()]
    .map(([muscle, sets]) => ({ muscle, sets: roundWeightedSets(sets), pct: max > 0 ? Math.round((sets / max) * 100) : 0 }))
    .sort((a, b) => b.sets - a.sets)
}

export type CompletedPrescription = {
  prescriptionId: string
  title: string
  workoutId: string
  completedAt: string
}

/**
 * Prescriptions réalisées (séance liée via `workouts.coach_prescription_id`),
 * la plus récente d'abord, une entrée par prescription (audit P0-04).
 */
export function completedPrescriptions(workouts: InsightWorkout[]): CompletedPrescription[] {
  const latest = new Map<string, CompletedPrescription>()
  for (const workout of workouts) {
    const prescriptionId = workout.coach_prescription_id ?? workout.coach_prescription?.id
    if (!prescriptionId) continue
    const completedAt = workout.ended_at ?? workout.started_at
    const existing = latest.get(prescriptionId)
    if (existing && existing.completedAt >= completedAt) continue
    latest.set(prescriptionId, {
      prescriptionId,
      title: workout.coach_prescription?.title ?? workout.title ?? 'Prescription',
      workoutId: workout.id,
      completedAt,
    })
  }
  return [...latest.values()].sort((a, b) => b.completedAt.localeCompare(a.completedAt))
}

/** FC moyenne des séances mesurées (montre) sur la période, arrondie (audit P1-05). */
export function averageWorkoutHeartRate(workouts: InsightWorkout[]): {
  avgBpm: number | null
  maxBpm: number | null
  measuredCount: number
} {
  const measured = workouts.filter((workout) => workout.heart_rate?.avg_bpm != null)
  if (measured.length === 0) return { avgBpm: null, maxBpm: null, measuredCount: 0 }
  const avg = measured.reduce((sum, workout) => sum + (workout.heart_rate?.avg_bpm ?? 0), 0) / measured.length
  const max = Math.max(...measured.map((workout) => workout.heart_rate?.max_bpm ?? 0))
  return { avgBpm: Math.round(avg), maxBpm: max > 0 ? max : null, measuredCount: measured.length }
}
