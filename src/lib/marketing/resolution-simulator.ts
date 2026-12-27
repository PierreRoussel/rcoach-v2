import { addWeeks } from 'date-fns'

import { KCAL_PER_KG } from '@/lib/nutrition/adaptive-tdee'
import { STRENGTH_LIFT_LABELS } from '@/lib/strength/strength-level'
import type { StrengthLift } from '@/lib/strength/strength-reference'

/**
 * Simulateurs des campagnes « bonnes résolutions » (`/objectif/*`) : modèles volontairement
 * simples, déterministes et prudents (estimation affichée comme telle). Aucune donnée n'est
 * envoyée : tout tourne dans le navigateur.
 */

export type SimulationPoint = { week: number; value: number }

export type SimulationMilestone = { week: number; label: string }

export type SimulationStat = { label: string; value: string }

export type ResolutionSimulation = {
  /** Semaines jusqu'à l'objectif (arrondi supérieur). */
  weeks: number
  targetDate: Date
  /** Courbe hebdomadaire de la valeur suivie (kg ou % de forme). */
  points: SimulationPoint[]
  unit: string
  startValue: number
  targetValue: number
  milestones: SimulationMilestone[]
  stats: SimulationStat[]
}

/** Plafond de simulation : au-delà, l'objectif est jugé trop lointain pour une promesse honnête. */
export const MAX_SIMULATION_WEEKS = 104

function roundTo(value: number, step: number) {
  return Math.round(value / step) * step
}

function formatKg(value: number) {
  return `${(Math.round(value * 10) / 10).toString().replace('.', ',')} kg`
}

// ─── Perte de poids ───────────────────────────────────────────────────────────

export type WeightLossPace = 'doux' | 'equilibre' | 'rapide'

/** Perte hebdomadaire en % du poids courant (fourchette usuelle 0,5–1 %/sem). */
export const WEIGHT_LOSS_WEEKLY_RATE: Record<WeightLossPace, number> = {
  doux: 0.004,
  equilibre: 0.007,
  rapide: 0.01,
}

export type WeightLossInput = {
  currentKg: number
  lossKg: number
  pace: WeightLossPace
}

export function isValidWeightLossInput(input: WeightLossInput) {
  return (
    Number.isFinite(input.currentKg) &&
    Number.isFinite(input.lossKg) &&
    input.currentKg >= 40 &&
    input.currentKg <= 250 &&
    input.lossKg >= 1 &&
    input.lossKg <= input.currentKg * 0.3
  )
}

export function simulateWeightLoss(
  input: WeightLossInput,
  startDate: Date,
): ResolutionSimulation | null {
  if (!isValidWeightLossInput(input)) return null

  const rate = WEIGHT_LOSS_WEEKLY_RATE[input.pace]
  const target = input.currentKg - input.lossKg
  const points: SimulationPoint[] = [{ week: 0, value: input.currentKg }]
  let weight = input.currentKg
  let week = 0

  while (weight > target && week < MAX_SIMULATION_WEEKS) {
    week += 1
    weight = Math.max(target, weight * (1 - rate))
    points.push({ week, value: Math.round(weight * 10) / 10 })
  }

  const firstKgWeek = points.find((p) => input.currentKg - p.value >= 1)?.week ?? week
  const halfWeek = points.find((p) => input.currentKg - p.value >= input.lossKg / 2)?.week ?? week
  const dailyDeficit = roundTo((input.currentKg * rate * KCAL_PER_KG) / 7, 10)

  const milestones: SimulationMilestone[] = [
    { week: firstKgWeek, label: 'Premier kilo en moins' },
  ]
  if (halfWeek > firstKgWeek && halfWeek < week) {
    milestones.push({ week: halfWeek, label: 'La moitié du chemin' })
  }
  milestones.push({ week, label: `Objectif ${formatKg(target)} atteint` })

  return {
    weeks: week,
    targetDate: addWeeks(startDate, week),
    points,
    unit: 'kg',
    startValue: input.currentKg,
    targetValue: target,
    milestones,
    stats: [
      { label: 'Par semaine', value: `−${formatKg(input.currentKg * rate)}` },
      { label: 'Déficit / jour', value: `≈ ${dailyDeficit} kcal` },
    ],
  }
}

// ─── Force (développé couché, squat, soulevé de terre) ────────────────────────

export type StrengthExperience = 'debutant' | 'intermediaire' | 'confirme'

/**
 * Paliers de charge (kg) qui règlent le rythme du modèle : sous le premier, la marge de
 * progression est grande ; au-dessus du dernier, elle se réduit. Hypothèse interne, jamais
 * affichée comme un classement (il faudrait le sexe et le poids de corps, cf. `rateStrength`).
 */
const STRENGTH_PACE_STEPS_KG: Record<StrengthLift, readonly [number, number, number]> = {
  bench: [55, 75, 95],
  squat: [70, 100, 130],
  deadlift: [85, 120, 155],
}

/** Gain hebdomadaire de départ (en % de la charge max), décroissant au fil des semaines. */
export const STRENGTH_BASE_WEEKLY_RATE: Record<StrengthExperience, number> = {
  debutant: 0.015,
  intermediaire: 0.006,
  confirme: 0.0025,
}

const STRENGTH_FREQUENCY_FACTOR: Record<number, number> = { 1: 0.6, 2: 0.85, 3: 1, 4: 1.05 }
const STRENGTH_RATE_DECAY = 0.985
/** Plancher du gain hebdomadaire : moitié du rythme de départ, au plus 0,2 %/sem. */
const STRENGTH_RATE_FLOOR_MAX = 0.002

/** Plus la charge de départ est basse, plus la marge de progression est grande. */
function strengthPaceFactor(lift: StrengthLift, currentKg: number) {
  const [low, mid, high] = STRENGTH_PACE_STEPS_KG[lift]
  if (currentKg < low) return 1.6
  if (currentKg < mid) return 1.3
  if (currentKg < high) return 1
  return 0.75
}

export type StrengthInput = {
  lift: StrengthLift
  currentKg: number
  gainKg: number
  experience: StrengthExperience
  sessionsPerWeek: number
}

export function isValidStrengthInput(input: StrengthInput) {
  return (
    Number.isFinite(input.currentKg) &&
    Number.isFinite(input.gainKg) &&
    input.currentKg >= 10 &&
    input.currentKg <= 400 &&
    input.gainKg >= 1 &&
    input.gainKg <= 100 &&
    input.sessionsPerWeek >= 1 &&
    input.sessionsPerWeek <= 4
  )
}

export function simulateStrength(
  input: StrengthInput,
  startDate: Date,
): ResolutionSimulation | null {
  if (!isValidStrengthInput(input)) return null

  const target = input.currentKg + input.gainKg
  const frequency = STRENGTH_FREQUENCY_FACTOR[Math.round(input.sessionsPerWeek)] ?? 1
  let rate = STRENGTH_BASE_WEEKLY_RATE[input.experience] * frequency * strengthPaceFactor(input.lift, input.currentKg)
  const floor = Math.min(STRENGTH_RATE_FLOOR_MAX, rate / 2)
  const points: SimulationPoint[] = [{ week: 0, value: input.currentKg }]
  let load = input.currentKg
  let week = 0

  while (load < target && week < MAX_SIMULATION_WEEKS) {
    week += 1
    load = Math.min(target, load * (1 + rate))
    rate = Math.max(floor, rate * STRENGTH_RATE_DECAY)
    points.push({ week, value: Math.round(load * 10) / 10 })
  }

  if (load < target) return null

  const firstRecordWeek =
    points.find((p) => p.value - input.currentKg >= 2.5)?.week ?? week

  const milestones: SimulationMilestone[] = [
    { week: firstRecordWeek, label: 'Premier record battu (+2,5 kg)' },
  ]
  const halfWeek = points.find((p) => p.value - input.currentKg >= input.gainKg / 2)?.week
  if (halfWeek && halfWeek > firstRecordWeek && halfWeek < week) {
    milestones.push({ week: halfWeek, label: `${formatKg(input.currentKg + input.gainKg / 2)} soulevés` })
  }
  milestones.push({ week, label: `${formatKg(target)} au ${STRENGTH_LIFT_LABELS[input.lift].toLowerCase()}` })

  const stats: SimulationStat[] = [
    { label: 'Séances', value: `${week * Math.round(input.sessionsPerWeek)}` },
    { label: 'En moyenne par mois', value: `+${formatKg((input.gainKg / week) * (52 / 12))}` },
  ]

  return {
    weeks: week,
    targetDate: addWeeks(startDate, week),
    points,
    unit: 'kg',
    startValue: input.currentKg,
    targetValue: target,
    milestones,
    stats,
  }
}

// ─── Reprise du sport ─────────────────────────────────────────────────────────

export type ComebackInactivity = 'moins_6_mois' | '6_24_mois' | 'plus_2_ans' | 'jamais'
export type ComebackFocus = 'forme' | 'tonifier' | 'muscle'

const COMEBACK_BASE_WEEKS: Record<ComebackInactivity, number> = {
  moins_6_mois: 6,
  '6_24_mois': 8,
  plus_2_ans: 10,
  jamais: 12,
}
const COMEBACK_FOCUS_FACTOR: Record<ComebackFocus, number> = { forme: 1, tonifier: 1.15, muscle: 1.3 }
const COMEBACK_FREQUENCY_FACTOR: Record<number, number> = { 2: 1.25, 3: 1, 4: 0.9, 5: 0.85 }
const COMEBACK_MINUTES_FACTOR: Record<number, number> = { 20: 1.15, 30: 1, 45: 0.95, 60: 0.9 }
/** Délai médian d'ancrage d'une habitude (~66 jours, Lally et al. 2010). */
const HABIT_DAYS = 66

export const COMEBACK_FOCUS_GOALS: Record<ComebackFocus, string> = {
  forme: 'En forme et plein d’énergie',
  tonifier: 'Corps tonique et ferme',
  muscle: 'Muscles visibles',
}

export type ComebackInput = {
  inactivity: ComebackInactivity
  sessionsPerWeek: number
  minutes: number
  focus: ComebackFocus
}

export function isValidComebackInput(input: ComebackInput) {
  return (
    input.inactivity in COMEBACK_BASE_WEEKS &&
    input.focus in COMEBACK_FOCUS_FACTOR &&
    input.sessionsPerWeek in COMEBACK_FREQUENCY_FACTOR &&
    input.minutes in COMEBACK_MINUTES_FACTOR
  )
}

export function simulateComeback(
  input: ComebackInput,
  startDate: Date,
): ResolutionSimulation | null {
  if (!isValidComebackInput(input)) return null

  const weeks = Math.max(
    4,
    Math.round(
      COMEBACK_BASE_WEEKS[input.inactivity] *
        COMEBACK_FOCUS_FACTOR[input.focus] *
        COMEBACK_FREQUENCY_FACTOR[input.sessionsPerWeek]! *
        COMEBACK_MINUTES_FACTOR[input.minutes]!,
    ),
  )

  // Courbe de « forme » 0 → 100 % (montée rapide puis plateau : 1 − e^(−3t)).
  const norm = 1 - Math.exp(-3)
  const points: SimulationPoint[] = Array.from({ length: weeks + 1 }, (_, week) => ({
    week,
    value: Math.round(((1 - Math.exp((-3 * week) / weeks)) / norm) * 100),
  }))

  const habitWeek = Math.min(
    weeks,
    Math.ceil((HABIT_DAYS / 7) * (COMEBACK_FREQUENCY_FACTOR[input.sessionsPerWeek] ?? 1)),
  )
  const milestones: SimulationMilestone[] = [
    { week: 2, label: 'Fini les grosses courbatures' },
    { week: Math.max(3, Math.round(weeks * 0.4)), label: 'Plus de souffle, plus d’énergie' },
  ]
  if (habitWeek > milestones[1]!.week && habitWeek < weeks) {
    milestones.push({ week: habitWeek, label: 'Le sport devient une habitude' })
  }
  milestones.push({ week: weeks, label: COMEBACK_FOCUS_GOALS[input.focus] })

  const sessions = weeks * input.sessionsPerWeek
  const hours = Math.round((sessions * input.minutes) / 60)

  return {
    weeks,
    targetDate: addWeeks(startDate, weeks),
    points,
    unit: '%',
    startValue: 0,
    targetValue: 100,
    milestones,
    stats: [
      { label: 'Séances', value: `${sessions}` },
      { label: 'Temps total', value: `${hours} h` },
    ],
  }
}
