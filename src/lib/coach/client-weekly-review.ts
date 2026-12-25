/**
 * Bilan de la semaine d'un client (SPEC-COACH-010, version « à la volée » sur la fiche).
 * Fonctions pures : réutilisent les données déjà chargées par la fiche client
 * (`useCoachClientInsights`) et les calculs de `client-insights`. Aucune requête dédiée.
 *
 * Opt-in athlète : la nutrition et le poids ne sont agrégés que si `access` l'autorise.
 * Sinon le bilan indique « non partagé », sans lire ces données.
 */
import { addDays, format, startOfWeek } from 'date-fns'
import { fr } from 'date-fns/locale'

import {
  averageWorkoutHeartRate,
  dateKey,
  matchPlannedSessions,
  workoutAverageRpe,
  workoutVolume,
  type InsightMeal,
  type InsightWeight,
  type InsightWorkout,
  type PlannedSession,
} from '@/lib/coach/client-insights'
import { NOT_SHARED_HINT, type CoachDataAccess } from '@/lib/coach/data-sharing'
import { countLabel, pluralWord } from '@/lib/i18n/plural'
import {
  hasAddedLoad,
  isBodyweightRepsLine,
  liftsFullBodyweight,
  setKindOf,
} from '@/lib/stats/exercise-metric'
import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'

export type WeeklyRecord = {
  exerciseName: string
  /** null pour un record de reps sans charge. */
  weightKg: number | null
  reps: number
  /** La charge est un lest ajouté au poids du corps. */
  isAddedLoad: boolean
  /** 1RM estimé (Epley) de la série ; null sans charge, et pour les tractions et dips. */
  oneRmKg: number | null
}

export type WeeklyNutrition =
  | { shared: false }
  | {
      shared: true
      loggedDays: number
      avgKcal: number | null
      kcalTarget: number | null
      /** Écart moyen à la cible (%), null sans cible ou sans saisie. */
      kcalDeltaPct: number | null
      avgProteinG: number | null
      proteinTargetG: number | null
    }

export type WeeklyWeight =
  | { shared: false }
  | {
      shared: true
      /** Dernière pesée de la semaine (kg). */
      latest: number | null
      /** Pesée de référence : la dernière avant la semaine, sinon la première de la semaine. */
      reference: number | null
      /** Variation latest - reference (kg), null si moins de deux pesées. */
      delta: number | null
      entries: number
    }

export type ClientWeeklyReview = {
  weekStartKey: string
  weekEndKey: string
  /** « du 14 au 20 déc. 2026 » */
  rangeLabel: string
  isCurrentWeek: boolean
  sessions: {
    done: number
    planned: number
    /** Séances planifiées de la semaine considérées faites (lien direct ou ±1 jour). */
    plannedDone: number
    /** Séances planifiées encore à venir (semaine en cours uniquement). */
    upcoming: number
    /** Séances réalisées issues d'une prescription du coach. */
    prescribed: number
  }
  volumeKg: number
  previousVolumeKg: number
  /** Variation du volume vs semaine précédente (%), null si la précédente est vide. */
  volumeDeltaPct: number | null
  activeDays: number
  avgRpe: number | null
  heartRate: { avgBpm: number | null; maxBpm: number | null; measuredCount: number }
  records: WeeklyRecord[]
  nutrition: WeeklyNutrition
  weight: WeeklyWeight
}

export type WeeklyReviewInput = {
  /** N'importe quel jour de la semaine voulue (heure locale). */
  weekOf: Date
  workouts: InsightWorkout[]
  planned: PlannedSession[]
  meals: InsightMeal[]
  weights: InsightWeight[]
  calorieTarget: number | null
  proteinTargetG?: number | null
  access: CoachDataAccess
  now?: Date
}

function mondayOf(date: Date): Date {
  return startOfWeek(date, { weekStartsOn: 1 })
}

/** Lundi (heure locale) de la semaine décalée de `offset` semaines par rapport à `now`. */
export function weekStartFromOffset(now: Date, offset: number): Date {
  // addDays travaille en jours calendaires locaux : robuste aux changements d'heure.
  return addDays(mondayOf(now), offset * 7)
}

function weekKeys(monday: Date): string[] {
  return Array.from({ length: 7 }, (_, index) => dateKey(addDays(monday, index)))
}

function workoutsBetween(workouts: InsightWorkout[], fromKey: string, toKey: string) {
  return workouts.filter((workout) => {
    const key = dateKey(new Date(workout.started_at))
    return key >= fromKey && key <= toKey
  })
}

function sumVolume(workouts: InsightWorkout[]) {
  return workouts.reduce((sum, workout) => sum + workoutVolume(workout), 0)
}

function average(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

type BestSets = {
  name: string
  /** Meilleure série chargée ; pour les tractions et dips, le lest le plus lourd. */
  loaded: { weightKg: number; reps: number; score: number } | null
  /** Meilleure série sans charge d'un exercice au poids du corps. */
  reps: number
  isAddedLoad: boolean
  fullBodyweight: boolean
}

/** Meilleures séries par exercice, séries de travail uniquement. */
function bestSetsByExercise(workouts: InsightWorkout[]) {
  const best = new Map<string, BestSets>()
  for (const workout of workouts) {
    for (const entry of workout.workout_exercises) {
      const name = entry.exercise?.name
      if (!name) continue
      const key = name.trim().toLowerCase()
      const current: BestSets = best.get(key) ?? {
        name,
        loaded: null,
        reps: 0,
        isAddedLoad: hasAddedLoad(entry),
        fullBodyweight: liftsFullBodyweight(entry.exercise),
      }
      for (const set of entry.sets) {
        const kind = setKindOf(set)
        if (kind === 'reps' && isBodyweightRepsLine(entry)) {
          current.reps = Math.max(current.reps, set.reps!)
        } else if (kind === 'load') {
          const weightKg = set.weight_kg!
          const reps = set.reps!
          // Lest d'abord, reps ensuite : un 1RM sur le lest seul serait faux.
          const score = current.fullBodyweight
            ? weightKg + reps / 1000
            : estimateOneRepMax(weightKg, reps)
          if (!current.loaded || score > current.loaded.score) {
            current.loaded = { weightKg, reps, score }
          }
        }
      }
      best.set(key, current)
    }
  }
  return best
}

/**
 * Records de la semaine face aux séances antérieures chargées : 1RM estimé, lest ou reps.
 * Un exercice sans historique avant la semaine n'est pas un record (première fois).
 * Aucune estimation tirée du lest : elle révélerait le poids d'un client qui ne le partage pas.
 */
export function weeklyRecords(workouts: InsightWorkout[], weekStartKey: string, weekEndKey: string): WeeklyRecord[] {
  const before = workouts.filter((workout) => dateKey(new Date(workout.started_at)) < weekStartKey)
  const during = workoutsBetween(workouts, weekStartKey, weekEndKey)
  const previous = bestSetsByExercise(before)
  const records: Array<{ record: WeeklyRecord; gain: number }> = []
  for (const [key, best] of bestSetsByExercise(during)) {
    const prior = previous.get(key)
    if (prior?.loaded && best.loaded && best.loaded.score > prior.loaded.score) {
      records.push({
        record: {
          exerciseName: best.name,
          weightKg: best.loaded.weightKg,
          reps: best.loaded.reps,
          isAddedLoad: best.isAddedLoad,
          oneRmKg: best.fullBodyweight ? null : best.loaded.score,
        },
        gain: best.loaded.score / prior.loaded.score,
      })
    }
    if (prior && prior.reps > 0 && best.reps > prior.reps) {
      records.push({
        record: { exerciseName: best.name, weightKg: null, reps: best.reps, isAddedLoad: false, oneRmKg: null },
        gain: best.reps / prior.reps,
      })
    }
  }
  return records.sort((a, b) => b.gain - a.gain).map(({ record }) => record)
}

/** « 110 kg × 5 », « 5 × +20 kg », « 14 reps ». */
export function formatWeeklyRecordSet({ weightKg, reps, isAddedLoad }: WeeklyRecord): string {
  if (weightKg == null) return countLabel(reps, 'rep')
  const load = `${fmt(weightKg, 2)} kg`
  return isAddedLoad ? `${reps} × +${load}` : `${load} × ${reps}`
}

function buildNutrition(input: WeeklyReviewInput, keys: Set<string>): WeeklyNutrition {
  if (!input.access.nutrition) return { shared: false }
  const kcalByDay = new Map<string, number>()
  const proteinByDay = new Map<string, number>()
  for (const meal of input.meals) {
    if (!keys.has(meal.logged_date)) continue
    kcalByDay.set(meal.logged_date, (kcalByDay.get(meal.logged_date) ?? 0) + (meal.calories ?? 0))
    proteinByDay.set(meal.logged_date, (proteinByDay.get(meal.logged_date) ?? 0) + (meal.protein_g ?? 0))
  }
  // Même règle que la tuile Diète : un jour à 0 kcal est un jour non rempli, exclu des moyennes.
  const logged = [...kcalByDay.entries()].filter(([, kcal]) => kcal > 0).map(([key]) => key)
  const avgKcal = average(logged.map((key) => kcalByDay.get(key) ?? 0))
  const avgProtein = average(logged.map((key) => proteinByDay.get(key) ?? 0))
  const kcalTarget = input.calorieTarget && input.calorieTarget > 0 ? input.calorieTarget : null
  const proteinTargetG = input.proteinTargetG && input.proteinTargetG > 0 ? Math.round(input.proteinTargetG) : null
  return {
    shared: true,
    loggedDays: logged.length,
    avgKcal: avgKcal == null ? null : Math.round(avgKcal),
    kcalTarget,
    kcalDeltaPct: avgKcal != null && kcalTarget ? Math.round(((avgKcal - kcalTarget) / kcalTarget) * 100) : null,
    avgProteinG: avgProtein == null ? null : Math.round(avgProtein),
    proteinTargetG,
  }
}

function buildWeight(input: WeeklyReviewInput, startKey: string, endKey: string): WeeklyWeight {
  if (!input.access.bodyMetrics) return { shared: false }
  const sorted = [...input.weights].sort((a, b) => a.logged_at.localeCompare(b.logged_at))
  const keyOf = (entry: InsightWeight) => dateKey(new Date(entry.logged_at))
  const inWeek = sorted.filter((entry) => keyOf(entry) >= startKey && keyOf(entry) <= endKey)
  const before = sorted.filter((entry) => keyOf(entry) < startKey).at(-1) ?? null
  const latest = inWeek.at(-1)?.weight_kg ?? null
  const referenceEntry = before ?? (inWeek.length > 1 ? inWeek[0] : null)
  const reference = referenceEntry?.weight_kg ?? null
  return {
    shared: true,
    latest,
    reference,
    delta: latest != null && reference != null ? Math.round((latest - reference) * 10) / 10 : null,
    entries: inWeek.length,
  }
}

export function buildClientWeeklyReview(input: WeeklyReviewInput): ClientWeeklyReview {
  const now = input.now ?? new Date()
  const monday = mondayOf(input.weekOf)
  const keys = weekKeys(monday)
  const startKey = keys[0]
  const endKey = keys[6]
  const previousMonday = addDays(monday, -7)
  const previousKeys = weekKeys(previousMonday)
  const todayKey = dateKey(now)

  const weekWorkouts = workoutsBetween(input.workouts, startKey, endKey)
  const previousWorkouts = workoutsBetween(input.workouts, previousKeys[0], previousKeys[6])

  const weekPlanned = input.planned.filter((session) => session.dateKey >= startKey && session.dateKey <= endKey)
  const matched = matchPlannedSessions(weekPlanned, input.workouts)
  const upcoming = weekPlanned.filter((session) => session.dateKey > todayKey && !matched.has(session.id)).length

  const volumeKg = Math.round(sumVolume(weekWorkouts))
  const previousVolumeKg = Math.round(sumVolume(previousWorkouts))
  const rpes = weekWorkouts.map(workoutAverageRpe).filter((value): value is number => value != null)
  const avgRpe = average(rpes)

  return {
    weekStartKey: startKey,
    weekEndKey: endKey,
    rangeLabel: weekRangeLabel(monday),
    isCurrentWeek: todayKey >= startKey && todayKey <= endKey,
    sessions: {
      done: weekWorkouts.length,
      planned: weekPlanned.length,
      plannedDone: matched.size,
      upcoming,
      prescribed: weekWorkouts.filter((workout) => workout.coach_prescription_id).length,
    },
    volumeKg,
    previousVolumeKg,
    volumeDeltaPct: previousVolumeKg > 0 ? Math.round(((volumeKg - previousVolumeKg) / previousVolumeKg) * 100) : null,
    activeDays: new Set(weekWorkouts.map((workout) => dateKey(new Date(workout.started_at)))).size,
    avgRpe: avgRpe == null ? null : Math.round(avgRpe * 10) / 10,
    heartRate: averageWorkoutHeartRate(weekWorkouts),
    records: weeklyRecords(input.workouts, startKey, endKey),
    nutrition: buildNutrition(input, new Set(keys)),
    weight: buildWeight(input, startKey, endKey),
  }
}

/** Titre court de la semaine affichée, relatif à la semaine en cours (offset ≤ 0). */
export function weekOffsetTitle(offset: number): string {
  if (offset === 0) return 'Cette semaine'
  if (offset === -1) return 'Semaine dernière'
  return `Il y a ${-offset} semaines`
}

/** Semaine sans séance (faite ou prévue), sans repas ni pesée partagés. */
export function isWeeklyReviewEmpty(review: ClientWeeklyReview): boolean {
  return (
    review.sessions.done === 0 &&
    review.sessions.planned === 0 &&
    (!review.nutrition.shared || review.nutrition.loggedDays === 0) &&
    (!review.weight.shared || review.weight.entries === 0)
  )
}

/** « du 14 au 20 déc. 2026 », « du 28 déc. 2026 au 3 janv. 2027 ». */
export function weekRangeLabel(monday: Date): string {
  const sunday = addDays(monday, 6)
  const sameYear = monday.getFullYear() === sunday.getFullYear()
  const sameMonth = sameYear && monday.getMonth() === sunday.getMonth()
  const start = format(monday, sameMonth ? 'd' : sameYear ? 'd MMM' : 'd MMM yyyy', { locale: fr })
  return `du ${start} au ${format(sunday, 'd MMM yyyy', { locale: fr })}`
}

// ---------------------------------------------------------------------------
// Texte à copier / email
// ---------------------------------------------------------------------------

function fmt(value: number, digits = 0) {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: digits })
}

function signed(value: number, digits = 0) {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmt(Math.abs(value), digits)}`
}

export function formatVolumeKg(kg: number): string {
  return kg >= 1000 ? `${fmt(kg / 1000, 1)} t` : `${fmt(kg)} kg`
}

export function sessionsSummary(review: ClientWeeklyReview): string {
  const { sessions } = review
  const done = countLabel(sessions.done, 'séance réalisée', 'séances réalisées')
  if (sessions.planned === 0) return `${done} (aucune séance planifiée)`
  const upcoming = sessions.upcoming > 0 ? `, ${sessions.upcoming} à venir` : ''
  return `${done} · ${sessions.plannedDone} / ${sessions.planned} ${pluralWord(sessions.planned, 'prévue faite', 'prévues faites')}${upcoming}`
}

export function volumeSummary(review: ClientWeeklyReview): string {
  const volume = formatVolumeKg(review.volumeKg)
  if (review.volumeDeltaPct == null) return `${volume} (semaine précédente sans volume)`
  return `${volume} (${signed(review.volumeDeltaPct)} % vs semaine précédente)`
}

export function nutritionSummary(nutrition: WeeklyNutrition): string {
  if (!nutrition.shared) return NOT_SHARED_HINT
  if (nutrition.loggedDays === 0 || nutrition.avgKcal == null) return 'Aucun repas saisi cette semaine'
  const kcal = `${fmt(nutrition.avgKcal)} kcal/j`
  const kcalTarget = nutrition.kcalTarget
    ? ` (objectif ${fmt(nutrition.kcalTarget)} kcal, ${signed(nutrition.kcalDeltaPct ?? 0)} %)`
    : ''
  const protein =
    nutrition.avgProteinG != null
      ? ` · protéines ${fmt(nutrition.avgProteinG)} g/j${nutrition.proteinTargetG ? ` (objectif ${fmt(nutrition.proteinTargetG)} g)` : ''}`
      : ''
  return `${kcal}${kcalTarget}${protein} · ${countLabel(nutrition.loggedDays, 'jour saisi', 'jours saisis')}`
}

export function weightSummary(weight: WeeklyWeight): string {
  if (!weight.shared) return NOT_SHARED_HINT
  if (weight.latest == null) return 'Aucune pesée cette semaine'
  const latest = `${fmt(weight.latest, 1)} kg`
  return weight.delta == null ? latest : `${latest} (${signed(weight.delta, 1)} kg)`
}

/** Texte prêt à coller dans un message ou un email. */
export function buildWeeklyReviewText(review: ClientWeeklyReview, clientName: string): string {
  const lines = [
    `Bilan de la semaine ${review.rangeLabel} — ${clientName}`,
    '',
    `• Séances : ${sessionsSummary(review)}`,
    `• Régularité : ${review.activeDays} / 7 jours actifs`,
    `• Volume : ${volumeSummary(review)}`,
  ]
  if (review.sessions.prescribed > 0) {
    lines.push(`• Prescriptions réalisées : ${review.sessions.prescribed}`)
  }
  if (review.avgRpe != null) lines.push(`• Effort perçu moyen : RPE ${fmt(review.avgRpe, 1)}`)
  if (review.heartRate.avgBpm != null) {
    lines.push(`• Fréquence cardiaque moyenne : ${review.heartRate.avgBpm} bpm`)
  }
  if (review.records.length > 0) {
    lines.push(`• Records : ${review.records.length}`)
    for (const record of review.records) {
      lines.push(
        `   – ${record.exerciseName} : ${formatWeeklyRecordSet(record)}${record.oneRmKg == null ? '' : ` (1RM estimé ${fmt(record.oneRmKg, 1)} kg)`}`,
      )
    }
  } else {
    lines.push('• Records : aucun cette semaine')
  }
  lines.push(`• Nutrition : ${nutritionSummary(review.nutrition)}`)
  lines.push(`• Poids : ${weightSummary(review.weight)}`)
  return lines.join('\n')
}

/** Lien `mailto:` prérempli avec le bilan (modifiable avant envoi). */
export function weeklyReviewMailto(email: string, clientName: string, review: ClientWeeklyReview): string {
  const firstName = clientName.includes('@') ? '' : ` ${clientName.split(/\s+/)[0]}`
  const subject = `Ton bilan de la semaine ${review.rangeLabel}`
  const body = `Bonjour${firstName},\n\nVoici ton bilan de la semaine :\n\n${buildWeeklyReviewText(review, clientName)}\n\nÀ bientôt !`
  return `mailto:${email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

// ---------------------------------------------------------------------------
// Indicateurs compacts (vue « Bilans de la semaine » multi-clients)
// ---------------------------------------------------------------------------

export type WeeklyReviewHighlight = {
  /** Valeur principale, courte. */
  value: string
  /** Précision en dessous (variation, objectif…), null si rien à ajouter. */
  hint: string | null
}

export type WeeklyReviewHighlights = {
  sessions: WeeklyReviewHighlight
  volume: WeeklyReviewHighlight
  nutrition: WeeklyReviewHighlight
  weight: WeeklyReviewHighlight
  records: WeeklyReviewHighlight
}

/**
 * Version courte du bilan pour une ligne de liste : mêmes chiffres que la tuile de la
 * fiche (même `ClientWeeklyReview`), formulés pour tenir dans une cellule.
 */
export function weeklyReviewHighlights(review: ClientWeeklyReview): WeeklyReviewHighlights {
  const { sessions, nutrition, weight, records } = review

  const sessionsHint =
    sessions.planned === 0
      ? 'Aucune séance planifiée'
      : `${sessions.plannedDone} / ${sessions.planned} ${pluralWord(sessions.planned, 'prévue faite', 'prévues faites')}${
          sessions.upcoming > 0 ? `, ${sessions.upcoming} à venir` : ''
        }`

  let nutritionHighlight: WeeklyReviewHighlight
  if (!nutrition.shared) {
    nutritionHighlight = { value: 'Non partagée', hint: null }
  } else if (nutrition.loggedDays === 0 || nutrition.avgKcal == null) {
    nutritionHighlight = { value: 'Aucun repas saisi', hint: null }
  } else {
    const target =
      nutrition.kcalTarget && nutrition.kcalDeltaPct != null ? `${signed(nutrition.kcalDeltaPct)} % vs objectif · ` : ''
    nutritionHighlight = {
      value: `${fmt(nutrition.avgKcal)} kcal/j`,
      hint: `${target}${countLabel(nutrition.loggedDays, 'jour saisi', 'jours saisis')}`,
    }
  }

  let weightHighlight: WeeklyReviewHighlight
  if (!weight.shared) {
    weightHighlight = { value: 'Non partagé', hint: null }
  } else if (weight.latest == null) {
    weightHighlight = { value: 'Aucune pesée', hint: null }
  } else {
    weightHighlight = {
      value: `${fmt(weight.latest, 1)} kg`,
      hint: weight.delta == null ? null : `${signed(weight.delta, 1)} kg`,
    }
  }

  return {
    sessions: { value: countLabel(sessions.done, 'séance', 'séances'), hint: sessionsHint },
    volume: {
      value: formatVolumeKg(review.volumeKg),
      hint: review.volumeDeltaPct == null ? null : `${signed(review.volumeDeltaPct)} % vs semaine précédente`,
    },
    nutrition: nutritionHighlight,
    weight: weightHighlight,
    records: {
      value: records.length === 0 ? 'Aucun' : countLabel(records.length, 'record', 'records'),
      hint: records.length === 0 ? null : records.map((record) => record.exerciseName).join(', '),
    },
  }
}
