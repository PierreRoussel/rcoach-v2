import { addDays, addMonths, differenceInCalendarDays, format, startOfMonth, subDays, subMonths } from 'date-fns'
import { fr } from 'date-fns/locale'

import { calculateBmr } from '@/lib/nutrition/tdee'

import { dateKey, type InsightMeal, type InsightWeight } from './client-insights'
import { countLabel, pluralWord } from '@/lib/i18n/plural'

/**
 * Diète × poids : séries agrégées (semaine / mois / année) et estimation du
 * maintien calorique par bilan énergétique.
 *
 * Règle commune : un jour à 0 kcal n'est pas un jour de jeûne mais un jour non
 * rempli. Il est exclu de toutes les moyennes et de toutes les estimations.
 */

/** kcal stockées par kg de masse corporelle (approximation usuelle). */
export const KCAL_PER_KG = 7700

/** Total kcal par jour, uniquement pour les jours réellement saisis (> 0 kcal). */
export function dailyKcal(meals: InsightMeal[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const meal of meals) {
    totals.set(meal.logged_date, (totals.get(meal.logged_date) ?? 0) + (meal.calories ?? 0))
  }
  for (const [key, kcal] of totals) {
    if (!(kcal > 0)) totals.delete(key)
  }
  return totals
}

/** Pesée par jour (moyenne si plusieurs pesées le même jour). */
export function dailyWeight(weights: InsightWeight[]): Map<string, number> {
  const sums = new Map<string, { sum: number; n: number }>()
  for (const entry of weights) {
    if (!Number.isFinite(entry.weight_kg) || entry.weight_kg <= 0) continue
    const key = dateKey(new Date(entry.logged_at))
    const current = sums.get(key) ?? { sum: 0, n: 0 }
    current.sum += entry.weight_kg
    current.n += 1
    sums.set(key, current)
  }
  return new Map([...sums].map(([key, { sum, n }]) => [key, sum / n]))
}

// ---------------------------------------------------------------------------
// Séries pour le graphique
// ---------------------------------------------------------------------------

export type BodyRange = 'week' | 'month' | 'year'

export const BODY_RANGE_LABELS: Record<BodyRange, string> = {
  week: 'Semaine',
  month: 'Mois',
  year: 'Année',
}

export type BodyBucket = {
  key: string
  /** Libellé court de l'axe X. */
  label: string
  /** Libellé complet (infobulle). */
  title: string
  /** Moyenne kcal/jour sur les jours saisis du bucket, null si aucun. */
  kcal: number | null
  /** Nombre de jours saisis dans le bucket. */
  loggedDays: number
  /** Nombre de jours du bucket (jours futurs exclus). */
  days: number
  /** Poids moyen du bucket, null si aucune pesée. */
  weight: number | null
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null
}

function bucketFor(
  key: string,
  label: string,
  title: string,
  dayKeys: string[],
  kcal: Map<string, number>,
  weight: Map<string, number>,
): BodyBucket {
  const kcalValues = dayKeys.map((d) => kcal.get(d)).filter((v): v is number => v != null)
  const weightValues = dayKeys.map((d) => weight.get(d)).filter((v): v is number => v != null)
  const avgKcal = mean(kcalValues)
  return {
    key,
    label,
    title,
    kcal: avgKcal == null ? null : Math.round(avgKcal),
    loggedDays: kcalValues.length,
    days: dayKeys.length,
    weight: mean(weightValues),
  }
}

/**
 * Semaine : 7 jours. Mois : 30 jours. Année : 12 mois calendaires (moyennes).
 * Chaque bucket porte la moyenne kcal/jour des jours saisis et le poids moyen.
 */
export function buildBodySeries(
  meals: InsightMeal[],
  weights: InsightWeight[],
  range: BodyRange,
  now = new Date(),
): BodyBucket[] {
  const kcal = dailyKcal(meals)
  const weight = dailyWeight(weights)
  if (range === 'year') {
    const buckets: BodyBucket[] = []
    const today = dateKey(now)
    for (let index = 11; index >= 0; index -= 1) {
      const start = startOfMonth(subMonths(now, index))
      const end = addMonths(start, 1)
      const keys: string[] = []
      for (let d = start; d < end; d = addDays(d, 1)) {
        const key = dateKey(d)
        if (key > today) break
        keys.push(key)
      }
      buckets.push(
        bucketFor(
          dateKey(start),
          format(start, 'MMM', { locale: fr }).replace('.', ''),
          format(start, 'MMMM yyyy', { locale: fr }),
          keys,
          kcal,
          weight,
        ),
      )
    }
    return buckets
  }
  const length = range === 'week' ? 7 : 30
  const buckets: BodyBucket[] = []
  for (let index = length - 1; index >= 0; index -= 1) {
    const day = subDays(now, index)
    const key = dateKey(day)
    buckets.push(
      bucketFor(
        key,
        range === 'week' ? format(day, 'EEE d', { locale: fr }) : format(day, 'd', { locale: fr }),
        format(day, 'EEEE d MMMM', { locale: fr }),
        [key],
        kcal,
        weight,
      ),
    )
  }
  return buckets
}

// ---------------------------------------------------------------------------
// Estimation du maintien (bilan énergétique)
// ---------------------------------------------------------------------------

export type TdeeConfidence = 'high' | 'medium' | 'low'

export type TdeeEstimate =
  | {
      status: 'ok'
      /** Dépense quotidienne estimée = calories de maintien (kcal/j). */
      maintenance: number
      /** Fourchette plausible (kcal/j). */
      low: number
      high: number
      confidence: TdeeConfidence
      /** Apport moyen sur les jours saisis de la fenêtre. */
      avgIntake: number
      /** Tendance de poids (kg/semaine, régression linéaire). */
      weeklyChangeKg: number
      /** Bilan moyen (kcal/j) : négatif = déficit. */
      balance: number
      windowDays: number
      loggedDays: number
      weighIns: number
      /** Corrélation de Pearson entre apport hebdo et variation de poids de la semaine suivante, si calculable. */
      weeklyCorrelation: number | null
      from: string
      to: string
    }
  | {
      status: 'insufficient'
      reasons: string[]
      windowDays: number
      loggedDays: number
      weighIns: number
    }

export const TDEE_WINDOW_DAYS = 42
export const TDEE_MIN_LOGGED_DAYS = 14
export const TDEE_MIN_WEIGH_INS = 4
export const TDEE_MIN_WEIGH_SPAN_DAYS = 14

function linearSlope(points: Array<{ x: number; y: number }>) {
  const n = points.length
  const mx = points.reduce((s, p) => s + p.x, 0) / n
  const my = points.reduce((s, p) => s + p.y, 0) / n
  let sxx = 0
  let sxy = 0
  for (const p of points) {
    sxx += (p.x - mx) ** 2
    sxy += (p.x - mx) * (p.y - my)
  }
  const slope = sxx > 0 ? sxy / sxx : 0
  let sse = 0
  for (const p of points) sse += (p.y - (my + slope * (p.x - mx))) ** 2
  // Erreur standard de la pente (kg/jour).
  const slopeSe = n > 2 && sxx > 0 ? Math.sqrt(sse / (n - 2) / sxx) : Infinity
  return { slope, slopeSe }
}

export function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length
  if (n < 3) return null
  const mx = xs.reduce((s, v) => s + v, 0) / n
  const my = ys.reduce((s, v) => s + v, 0) / n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i += 1) {
    sxy += (xs[i] - mx) * (ys[i] - my)
    sxx += (xs[i] - mx) ** 2
    syy += (ys[i] - my) ** 2
  }
  if (sxx === 0 || syy === 0) return null
  return sxy / Math.sqrt(sxx * syy)
}

/**
 * Corrélation semaine par semaine : apport moyen de la semaine S (jours saisis)
 * vs variation du poids moyen entre S et S+1. Indicatif : sur peu de semaines,
 * le bruit (eau, glycogène) domine.
 */
export function weeklyIntakeWeightCorrelation(
  kcal: Map<string, number>,
  weight: Map<string, number>,
  now: Date,
  weeks: number,
): number | null {
  const intake: Array<number | null> = []
  const avgWeight: Array<number | null> = []
  for (let w = weeks - 1; w >= 0; w -= 1) {
    const keys = Array.from({ length: 7 }, (_, i) => dateKey(subDays(now, w * 7 + 6 - i)))
    const k = keys.map((d) => kcal.get(d)).filter((v): v is number => v != null)
    const p = keys.map((d) => weight.get(d)).filter((v): v is number => v != null)
    intake.push(k.length >= 4 ? mean(k) : null)
    avgWeight.push(p.length ? mean(p) : null)
  }
  const xs: number[] = []
  const ys: number[] = []
  for (let i = 0; i < weeks - 1; i += 1) {
    const x = intake[i]
    const w0 = avgWeight[i]
    const w1 = avgWeight[i + 1]
    if (x != null && w0 != null && w1 != null) {
      xs.push(x)
      ys.push(w1 - w0)
    }
  }
  return xs.length >= 4 ? pearson(xs, ys) : null
}

/**
 * Maintien = apport moyen (jours saisis) − variation de poids × 7700 kcal/kg.
 * La pente de poids vient d'une régression linéaire sur les pesées de la
 * fenêtre, plus robuste que « dernière − première pesée ».
 */
export function estimateMaintenance(
  meals: InsightMeal[],
  weights: InsightWeight[],
  now = new Date(),
  windowDays = TDEE_WINDOW_DAYS,
): TdeeEstimate {
  const kcal = dailyKcal(meals)
  const weight = dailyWeight(weights)
  const fromDate = subDays(now, windowDays - 1)
  const from = dateKey(fromDate)
  const to = dateKey(now)
  const inWindow = (key: string) => key >= from && key <= to

  const intakeValues = [...kcal].filter(([k]) => inWindow(k)).map(([, v]) => v)
  const weighIns = [...weight]
    .filter(([k]) => inWindow(k))
    .map(([k, v]) => ({ x: differenceInCalendarDays(new Date(`${k}T12:00:00`), fromDate), y: v }))
    .sort((a, b) => a.x - b.x)

  const span = weighIns.length > 1 ? weighIns.at(-1)!.x - weighIns[0].x : 0
  const reasons: string[] = []
  if (intakeValues.length < TDEE_MIN_LOGGED_DAYS) {
    reasons.push(
      `${countLabel(intakeValues.length, 'jour')} de diète ${pluralWord(intakeValues.length, 'saisi')} sur ${windowDays} (minimum ${TDEE_MIN_LOGGED_DAYS})`,
    )
  }
  if (weighIns.length < TDEE_MIN_WEIGH_INS) {
    reasons.push(`${countLabel(weighIns.length, 'pesée')} sur ${windowDays} jours (minimum ${TDEE_MIN_WEIGH_INS})`)
  } else if (span < TDEE_MIN_WEIGH_SPAN_DAYS) {
    reasons.push(`Pesées étalées sur ${span} jours seulement (minimum ${TDEE_MIN_WEIGH_SPAN_DAYS})`)
  }
  if (reasons.length) {
    return {
      status: 'insufficient',
      reasons,
      windowDays,
      loggedDays: intakeValues.length,
      weighIns: weighIns.length,
    }
  }

  const avgIntake = mean(intakeValues)!
  const { slope, slopeSe } = linearSlope(weighIns)
  const balance = slope * KCAL_PER_KG
  const maintenance = avgIntake - balance
  // Incertitude : erreur sur la pente (≈ 95 %) + erreur type sur l'apport moyen.
  const sdIntake = Math.sqrt(
    intakeValues.reduce((s, v) => s + (v - avgIntake) ** 2, 0) / Math.max(1, intakeValues.length - 1),
  )
  const margin = Math.sqrt((1.96 * slopeSe * KCAL_PER_KG) ** 2 + ((1.96 * sdIntake) / Math.sqrt(intakeValues.length)) ** 2)
  const coverage = intakeValues.length / windowDays
  const confidence: TdeeConfidence =
    margin <= 250 && coverage >= 0.7 && weighIns.length >= 8
      ? 'high'
      : margin <= 450 && coverage >= 0.45
        ? 'medium'
        : 'low'
  const round = (v: number) => Math.round(v / 10) * 10
  return {
    status: 'ok',
    maintenance: round(maintenance),
    low: round(maintenance - Math.min(margin, 1500)),
    high: round(maintenance + Math.min(margin, 1500)),
    confidence,
    avgIntake: Math.round(avgIntake),
    weeklyChangeKg: slope * 7,
    balance: Math.round(balance),
    windowDays,
    loggedDays: intakeValues.length,
    weighIns: weighIns.length,
    weeklyCorrelation: weeklyIntakeWeightCorrelation(kcal, weight, now, Math.floor(windowDays / 7)),
    from,
    to,
  }
}

export const TDEE_CONFIDENCE_LABELS: Record<TdeeConfidence, string> = {
  high: 'Fiable',
  medium: 'Indicative',
  low: 'Peu fiable',
}

/** Apport cible pour une variation de poids hebdomadaire donnée (kg/sem). */
export function intakeForWeeklyChange(maintenance: number, kgPerWeek: number) {
  return Math.round((maintenance + (kgPerWeek * KCAL_PER_KG) / 7) / 10) * 10
}

// ---------------------------------------------------------------------------
// Métabolisme de base (Mifflin-St Jeor)
// ---------------------------------------------------------------------------

export type BmrEstimate =
  | { status: 'ok'; bmr: number; sex: 'male' | 'female'; age: number; heightCm: number; weightKg: number }
  | { status: 'missing'; missing: string[] }

export function estimateBmr(input: {
  sex: 'male' | 'female' | null | undefined
  age: number | null | undefined
  heightCm: number | null | undefined
  weightKg: number | null | undefined
}): BmrEstimate {
  const missing: string[] = []
  if (input.sex !== 'male' && input.sex !== 'female') missing.push('sexe')
  if (!input.age || input.age <= 0) missing.push('âge')
  if (!input.heightCm || input.heightCm <= 0) missing.push('taille')
  if (!input.weightKg || input.weightKg <= 0) missing.push('poids')
  if (missing.length) return { status: 'missing', missing }
  const values = {
    sex: input.sex as 'male' | 'female',
    age: input.age!,
    heightCm: Number(input.heightCm),
    weightKg: input.weightKg!,
  }
  return { status: 'ok', bmr: Math.round(calculateBmr(values)), ...values }
}
