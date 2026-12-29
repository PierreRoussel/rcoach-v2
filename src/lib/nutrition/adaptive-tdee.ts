import { differenceInCalendarDays, subDays } from 'date-fns'

import { countLabel, pluralWord } from '@/lib/i18n/plural'
import { toDateKey } from '@/lib/nutrition/dates'

/**
 * Dépense énergétique « adaptative » (TDEE observé) par bilan énergétique :
 *
 *   maintien ≈ apport moyen saisi − pente du poids (kg/j) × 7 700 kcal/kg
 *
 * Module partagé coach (fiche client) et athlète (objectif adaptatif) : une
 * seule implémentation, des seuils paramétrables par appelant.
 *
 * Garde-fous communs :
 * - un jour à 0 kcal n'est pas un jour de jeûne mais un jour non rempli : exclu ;
 * - un jour manifestement incomplet (bien en dessous des autres jours saisis)
 *   est exclu de l'apport moyen ;
 * - la tendance de poids est une pente robuste (Theil-Sen : médiane des pentes
 *   entre pesées), peu sensible à une pesée isolée (rétention d'eau, repas salé) ;
 * - nombre minimal de jours saisis, de pesées et d'étalement des pesées.
 *
 * C'est une estimation, pas une mesure : 7 700 kcal/kg est une approximation
 * usuelle et l'eau ou le glycogène font varier le poids d'un jour à l'autre.
 */

/** kcal stockées par kg de masse corporelle (approximation usuelle). */
export const KCAL_PER_KG = 7700

/** Sous ce total, un jour saisi est considéré comme incomplet (oubli de repas). */
export const INCOMPLETE_DAY_MIN_KCAL = 600
/** Un jour sous ce ratio de la médiane des jours saisis est considéré comme incomplet. */
export const INCOMPLETE_DAY_MEDIAN_RATIO = 0.5

export type IntakeEntry = {
  logged_date: string
  calories?: number | null
}

export type WeighInEntry = { weight_kg: number; logged_at: string }

/** Total kcal par jour, uniquement pour les jours réellement saisis (> 0 kcal). */
export function dailyKcal(meals: IntakeEntry[]): Map<string, number> {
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
export function dailyWeight(weights: WeighInEntry[]): Map<string, number> {
  const sums = new Map<string, { sum: number; n: number }>()
  for (const entry of weights) {
    if (!Number.isFinite(entry.weight_kg) || entry.weight_kg <= 0) continue
    const date = new Date(entry.logged_at)
    if (Number.isNaN(date.getTime())) continue
    const key = toDateKey(date)
    const current = sums.get(key) ?? { sum: 0, n: 0 }
    current.sum += entry.weight_kg
    current.n += 1
    sums.set(key, current)
  }
  return new Map([...sums].map(([key, { sum, n }]) => [key, sum / n]))
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null
}

function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Sépare les jours complets des jours manifestement incomplets : total sous
 * `INCOMPLETE_DAY_MIN_KCAL` ou sous la moitié de la médiane des jours saisis.
 */
export function splitIncompleteDays(kcal: Map<string, number>): {
  complete: Map<string, number>
  incomplete: string[]
} {
  const med = median([...kcal.values()]) ?? 0
  const threshold = Math.max(INCOMPLETE_DAY_MIN_KCAL, med * INCOMPLETE_DAY_MEDIAN_RATIO)
  const complete = new Map<string, number>()
  const incomplete: string[] = []
  for (const [key, value] of kcal) {
    if (value < threshold) incomplete.push(key)
    else complete.set(key, value)
  }
  return { complete, incomplete: incomplete.sort() }
}

type Point = { x: number; y: number }

/** Régression linéaire : pente et erreur standard de la pente. */
export function linearSlope(points: Point[]) {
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

/**
 * Pente de Theil-Sen : médiane des pentes entre toutes les paires de pesées.
 * Une ou deux pesées aberrantes (rétention d'eau) ne la déplacent presque pas,
 * contrairement à la régression linéaire.
 */
export function theilSenSlope(points: Point[]): number {
  const slopes: number[] = []
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const dx = points[j].x - points[i].x
      if (dx !== 0) slopes.push((points[j].y - points[i].y) / dx)
    }
  }
  return median(slopes) ?? 0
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
    const keys = Array.from({ length: 7 }, (_, i) => toDateKey(subDays(now, w * 7 + 6 - i)))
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
      /** Apport moyen sur les jours complets de la fenêtre. */
      avgIntake: number
      /** Tendance de poids (kg/semaine, pente robuste). */
      weeklyChangeKg: number
      /** Bilan moyen (kcal/j) : négatif = déficit. */
      balance: number
      windowDays: number
      /** Jours complets retenus. */
      loggedDays: number
      /** Jours saisis mais écartés car incomplets. */
      incompleteDays: number
      weighIns: number
      weighSpanDays: number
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
      incompleteDays: number
      weighIns: number
      weighSpanDays: number
    }

export const TDEE_WINDOW_DAYS = 42
export const TDEE_MIN_LOGGED_DAYS = 14
export const TDEE_MIN_WEIGH_INS = 4
export const TDEE_MIN_WEIGH_SPAN_DAYS = 14

export type MaintenanceOptions = {
  windowDays?: number
  minLoggedDays?: number
  minWeighIns?: number
  minWeighSpanDays?: number
}

/**
 * Maintien = apport moyen (jours complets) − pente du poids × 7 700 kcal/kg,
 * sur les `windowDays` derniers jours (aujourd'hui inclus).
 */
export function estimateMaintenance(
  meals: IntakeEntry[],
  weights: WeighInEntry[],
  now = new Date(),
  options: MaintenanceOptions = {},
): TdeeEstimate {
  const {
    windowDays = TDEE_WINDOW_DAYS,
    minLoggedDays = TDEE_MIN_LOGGED_DAYS,
    minWeighIns = TDEE_MIN_WEIGH_INS,
    minWeighSpanDays = TDEE_MIN_WEIGH_SPAN_DAYS,
  } = options
  const fromDate = subDays(now, windowDays - 1)
  const from = toDateKey(fromDate)
  const to = toDateKey(now)
  const inWindow = (key: string) => key >= from && key <= to

  const kcalInWindow = new Map([...dailyKcal(meals)].filter(([k]) => inWindow(k)))
  const { complete: kcal, incomplete } = splitIncompleteDays(kcalInWindow)
  const weight = dailyWeight(weights)

  const intakeValues = [...kcal.values()]
  const weighIns = [...weight]
    .filter(([k]) => inWindow(k))
    .map(([k, v]) => ({ x: differenceInCalendarDays(new Date(`${k}T12:00:00`), fromDate), y: v }))
    .sort((a, b) => a.x - b.x)

  const span = weighIns.length > 1 ? weighIns.at(-1)!.x - weighIns[0].x : 0
  const reasons: string[] = []
  if (intakeValues.length < minLoggedDays) {
    reasons.push(
      `${countLabel(intakeValues.length, 'jour')} de diète ${pluralWord(intakeValues.length, 'saisi')} sur ${windowDays} (minimum ${minLoggedDays})`,
    )
  }
  if (weighIns.length < minWeighIns) {
    reasons.push(`${countLabel(weighIns.length, 'pesée')} sur ${windowDays} jours (minimum ${minWeighIns})`)
  } else if (span < minWeighSpanDays) {
    reasons.push(`Pesées étalées sur ${span} jours seulement (minimum ${minWeighSpanDays})`)
  }
  if (reasons.length) {
    return {
      status: 'insufficient',
      reasons,
      windowDays,
      loggedDays: intakeValues.length,
      incompleteDays: incomplete.length,
      weighIns: weighIns.length,
      weighSpanDays: span,
    }
  }

  const avgIntake = mean(intakeValues)!
  const { slopeSe } = linearSlope(weighIns)
  const slope = theilSenSlope(weighIns)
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
    incompleteDays: incomplete.length,
    weighIns: weighIns.length,
    weighSpanDays: span,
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

/** Variation de poids attendue (kg/sem) en mangeant `intake` kcal/j : inverse de `intakeForWeeklyChange`. */
export function weeklyChangeForIntake(maintenance: number, intake: number) {
  return ((intake - maintenance) * 7) / KCAL_PER_KG
}

/** Apport cible pour une variation de poids hebdomadaire donnée (kg/sem). */
export function intakeForWeeklyChange(maintenance: number, kgPerWeek: number) {
  return Math.round((maintenance + (kgPerWeek * KCAL_PER_KG) / 7) / 10) * 10
}
