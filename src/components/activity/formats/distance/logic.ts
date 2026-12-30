import { type StepDone, stepsDone } from '@/components/activity/formats/distance/plan'
import { distanceProfile, type DistanceProfile } from '@/components/activity/formats/distance/profile'
import { readSetup } from '@/components/activity/formats/distance/setup'
import { formatClock } from '@/lib/activity/format'
import { gpsResult } from '@/lib/activity/gps/result'
import { KILOMETER } from '@/lib/activity/gps/track'
import { activeSeconds, activityEndedAt, activityMarks, splitDurations } from '@/lib/activity/session'
import type { ActivityDraft, ActivityFields, ActivityResult, ActivityView } from '@/lib/activity/types'
import { countLabel } from '@/lib/i18n/plural'

export const LAP = 'lap'
export const STEP = 'step'
const MAX_METERS = 1_000_000
const MAX_CLIMB = 9_000

const number = (value: number, digits = 0) => value.toLocaleString('fr-FR', { maximumFractionDigits: digits })
const isPositive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

/** « 8,2 » ou « 1 000 » → mètres selon l'unité du sport ; vide, nul ou illisible → null. */
export function parseDistance(value: unknown, unit: DistanceProfile['unit']): number | null {
  if (typeof value !== 'string') return null
  const text = value.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(text)) return null
  const meters = Math.round(Number(text) * (unit === 'km' ? 1_000 : 1))
  return meters > 0 && meters <= MAX_METERS ? meters : null
}

const isTyped = (value: unknown) => typeof value === 'string' && value.trim() !== ''

function parseClimb(value: unknown): number | null {
  const meters = parseDistance(value, 'm')
  return meters !== null && meters <= MAX_CLIMB ? meters : null
}

export function distanceError(fields: ActivityFields, { unit }: DistanceProfile): string | null {
  if (!isTyped(fields.distance) || parseDistance(fields.distance, unit) !== null) return null
  return unit === 'km'
    ? 'Écris un nombre de kilomètres, par exemple 8,2.'
    : 'Écris un nombre de mètres, par exemple 1 000.'
}

export function climbError(fields: ActivityFields): string | null {
  return isTyped(fields.climb) && parseClimb(fields.climb) === null
    ? `Écris un dénivelé en mètres, jusqu’à ${number(MAX_CLIMB)}.`
    : null
}

/** Distance dans l'unité du sport, sans l'unité : « 8,2 », « 1 000 ». */
export function distanceValue(meters: number, { unit }: DistanceProfile): string {
  return unit === 'km' ? number(meters / 1_000, 2) : number(meters)
}

export function formatDistance(meters: number, profile: DistanceProfile): string {
  return `${distanceValue(meters, profile)} ${profile.unit}`
}

/** Longueur d'un tour ou d'une répétition : toujours en mètres sous le kilomètre. */
export function formatLength(meters: number): string {
  return meters >= 1_000 && meters % 100 === 0 ? `${number(meters / 1_000, 1)} km` : `${number(meters)} m`
}

/** Secondes pour `per` mètres, ou km/h. */
export function rateValue(seconds: number, meters: number | null, profile: DistanceProfile): number | null {
  if (!isPositive(meters) || !isPositive(seconds)) return null
  return profile.rate === 'speed' ? (meters / seconds) * 3.6 : (seconds / meters) * profile.per
}

export function formatRate(value: number, profile: DistanceProfile): string {
  return profile.rate === 'speed'
    ? value.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    : formatClock(Math.round(value))
}

export function rateUnit({ rate, per }: DistanceProfile): string {
  return rate === 'speed' ? 'km/h' : per === 1_000 ? '/km' : `/${per} m`
}

export function rateLabel(profile: DistanceProfile): string {
  const name = profile.rate === 'speed' ? 'Vitesse' : profile.per === 1_000 ? 'Allure' : 'Rythme'
  return `${name} ${rateUnit(profile)}`
}

/** Temps prévu sur une distance au rythme visé (`target` : même unité que `rateValue`). */
export function secondsAtTarget(meters: number, target: number, profile: DistanceProfile): number {
  return profile.rate === 'speed' ? (meters / target) * 3.6 : (meters / profile.per) * target
}

export type DistanceGoal = { m?: number; s?: number }
export type DistanceDetails = {
  laps: number[]
  /** Longueur d'un tour ; null si elle n'est pas connue (toujours en version 1). */
  lapM: number | null
  steps: StepDone[]
  goal: DistanceGoal | null
  climbM: number | null
  gps: boolean
  /** Tracé gardé sur le téléphone de la séance ; null sans tracé. */
  track: string | null
}

const STEP_KINDS = ['warm', 'fast', 'rest', 'cool']

/** Relit le détail d'une séance : une valeur abîmée est ignorée, jamais affichée. */
export function readDetails({ details }: Pick<ActivityView, 'details'>): DistanceDetails {
  const goal = details.goal as DistanceGoal | null | undefined
  return {
    laps: Array.isArray(details.laps) ? details.laps.filter(isPositive) : [],
    lapM: isPositive(details.lapM) ? details.lapM : null,
    steps: Array.isArray(details.steps)
      ? (details.steps as Array<Partial<StepDone> | null>).flatMap((step) =>
          step && STEP_KINDS.includes(step.kind as string) && isPositive(step.s)
            ? [{ kind: step.kind!, s: step.s, ...(isPositive(step.m) ? { m: step.m } : {}) }]
            : [],
        )
      : [],
    goal: goal && (isPositive(goal.m) || isPositive(goal.s)) ? goal : null,
    climbM: isPositive(details.climbM) ? details.climbM : null,
    gps: details.source === 'gps',
    track: typeof details.track === 'string' ? details.track : null,
  }
}

/** Tours d'une séance en direct, et la distance qu'ils donnent si leur longueur est connue. */
export function draftLaps(draft: ActivityDraft): { laps: number[]; lapM: number | null; meters: number | null } {
  const gps = gpsResult(draft)
  if (gps) return { laps: gps.laps, lapM: KILOMETER, meters: gps.m || null }
  const setup = readSetup(draft.setup, draft.sportKey)
  if (setup.mode === 'intervals') return { laps: [], lapM: null, meters: null }
  const laps = splitDurations(activityMarks(draft.events, LAP))
  const lapM = setup.lapM > 0 ? setup.lapM : null
  return { laps, lapM, meters: lapM && laps.length > 0 ? lapM * laps.length : null }
}

/** Distance saisie, ou celle des tours tant que rien n'a été tapé. */
export function sessionMeters(fields: ActivityFields, sportKey: string, draft?: ActivityDraft): number | null {
  if (typeof fields.distance === 'string') return parseDistance(fields.distance, distanceProfile(sportKey).unit)
  return draft ? draftLaps(draft).meters : null
}

export function buildDistanceResult({
  draft,
  fields,
  sportKey,
}: {
  draft?: ActivityDraft
  fields: ActivityFields
  sportKey: string
}): ActivityResult {
  const setup = draft ? readSetup(draft.setup, sportKey) : null
  const { laps, lapM } = draft ? draftLaps(draft) : { laps: [], lapM: null }
  const steps =
    draft && setup?.mode === 'intervals'
      ? stepsDone(setup, activityMarks(draft.events, STEP), activeSeconds(draft.events, activityEndedAt(draft.events)))
      : []
  const gps = gpsResult(draft)
  const climbM = distanceProfile(sportKey).climb ? parseClimb(fields.climb) : null
  const goal: DistanceGoal | null =
    setup?.mode === 'goal' ? (setup.goalKind === 'distance' ? { m: setup.goalM } : { s: setup.goalS }) : null
  return {
    distanceM: sessionMeters(fields, sportKey, draft),
    details: {
      v: 2,
      ...(laps.length > 0 ? { laps, ...(lapM ? { lapM } : {}) } : {}),
      ...(steps.length > 0 ? { steps } : {}),
      ...(goal ? { goal } : {}),
      ...(climbM ? { climbM } : {}),
      ...(draft && gps?.m ? { source: 'gps', track: draft.clientId, ...(gps.gapM > 0 ? { gapM: gps.gapM } : {}) } : {}),
    },
  }
}

export function distanceSummary(activity: ActivityView): string {
  const duration = formatClock(activity.moving_seconds)
  if (activity.distance_m) return `${formatDistance(activity.distance_m, distanceProfile(activity.sport_key))} en ${duration}`
  const reps = repeatLabel(readDetails(activity).steps)
  return reps ? `${reps} en ${duration}` : duration
}

/** « 6 × 400 m », « 10 × 0:30 » ; une partie en mètres interrompue ne compte pas. Null sans partie rapide. */
export function repeatLabel(steps: readonly StepDone[]): string | null {
  const fast = steps.filter(({ kind }) => kind === 'fast')
  const measured = fast.filter(({ m }) => m)
  const count = measured.length || fast.length
  if (count === 0) return null
  const [first] = measured.length > 0 ? measured : fast
  if (measured.length > 0) {
    if (measured.every(({ m }) => m === first!.m)) return `${count} × ${formatLength(first!.m!)}`
  } else if (fast.every(({ s }) => s === first!.s)) return `${count} × ${formatClock(first!.s)}`
  return countLabel(count, 'partie rapide', 'parties rapides')
}

/** Hauteur d'une barre, de 0,42 (le tour le plus lent) à 1 (le plus rapide). */
export function lapHeights(laps: readonly number[]): number[] {
  const slowest = Math.max(...laps)
  const spread = slowest - Math.min(...laps)
  return laps.map((lap) => (spread === 0 ? 0.75 : 0.42 + (0.58 * (slowest - lap)) / spread))
}
