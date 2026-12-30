import {
  endSeconds,
  intervalPhase,
  isStepped,
  planKey,
  planLabel,
  readPlan,
  repsInRound,
  roundReps,
  targetMarks,
  type WodPlan,
} from '@/components/activity/formats/wod/plan'
import type { FieldsContext } from '@/components/activity/formats/contract'
import { formatActivityDuration, formatClock } from '@/lib/activity/format'
import { activeSeconds, activityEndedAt, activityMarks, splitDurations } from '@/lib/activity/session'
import type { ActivityEvent, ActivityFields, ActivityResult, ActivityView } from '@/lib/activity/types'
import { countLabel } from '@/lib/i18n/plural'

export const ROUND = 'round'
/** Deux appuis plus proches ne comptent qu'une fois. */
const DOUBLE_TAP_SECONDS = 3
/** `details` est borné à 32 Ko en base. */
const MAX_ROUNDS = 500

const NUMBER = /^\d{1,5}$/

function count(value: unknown): number | null {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 0 ? value : null
  return typeof value === 'string' && NUMBER.test(value.trim()) ? Number(value) : null
}

function numbers(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number' && item >= 0) : []
}

/** Durée de chaque tour, ou de chaque étape. */
export function roundDurations(activity: Pick<ActivityView, 'details'>): number[] {
  return numbers(activity.details.rounds)
}

/** Instant où `seconds` secondes actives ont été atteintes : la fin exacte, même écran verrouillé. */
export function instantAt(events: readonly ActivityEvent[], seconds: number): number | null {
  let left = seconds * 1_000
  let since: number | null = null
  for (const event of events) {
    if (event.type === 'start' || event.type === 'resume') since ??= event.at
    else if (event.type === 'pause' || event.type === 'finish') {
      if (since === null) continue
      if (event.at - since >= left) return since + left
      left -= event.at - since
      since = null
    }
  }
  return since === null ? null : since + left
}

/** « Tour fini » : note le tour, et termine la séance au dernier prévu. */
export function pressRound(
  { target, done, current }: { target: number | null; done: number; current: number },
  mark: () => void,
  finish: () => void,
) {
  if (target === null || done < target) {
    // Deux appuis rapprochés : le second est un rebond.
    if (done > 0 && current < DOUBLE_TAP_SECONDS) return
    mark()
  }
  if (target !== null && done >= target - 1) finish()
}

/** Le chrono a tapé la limite avant la fin du travail prévu. */
function isCapped(plan: WodPlan, done: number, seconds: number): boolean {
  const target = targetMarks(plan)
  const end = endSeconds(plan)
  return target !== null && done < target && end !== null && seconds >= end
}

export function buildWodResult({
  draft,
  fields = {},
}: Partial<FieldsContext> & { fields?: ActivityFields }): ActivityResult {
  const extra = count(fields.extra)
  const common = {
    ...(extra ? { extra } : {}),
    ...(fields.scaled === true ? { scaled: true } : {}),
  }
  if (!draft) {
    const name = typeof fields.name === 'string' ? fields.name.trim() : ''
    const done = count(fields.rounds)
    return {
      details: { v: 2, ...(name ? { plan: { type: 'free', name } } : {}), ...(done ? { count: done } : {}), ...common },
    }
  }
  const plan = readPlan(draft.setup)
  const rounds = splitDurations(activityMarks(draft.events, ROUND)).slice(0, MAX_ROUNDS)
  const seconds = activeSeconds(draft.events, activityEndedAt(draft.events))
  const reps = Array.isArray(fields.reps) ? fields.reps.slice(0, plan.sets).map((value) => count(value) ?? 0) : []
  return {
    details: {
      v: 2,
      plan,
      ...(rounds.length > 0 ? { rounds } : {}),
      ...common,
      ...(isCapped(plan, rounds.length, seconds) ? { capped: true } : {}),
      ...(plan.type === 'tabata' && reps.some(Boolean) ? { reps } : {}),
    },
  }
}

export function wodFieldsError(fields: ActivityFields): string | null {
  for (const key of ['rounds', 'extra']) {
    const value = fields[key]
    if (value !== undefined && value !== '' && count(value) === null) return 'Indique un nombre entier.'
  }
  return null
}

export type WodScore = {
  plan: WodPlan
  /** Tours finis, ou étapes. */
  done: number
  extra: number
  /** Total des reps, si les mouvements le permettent. */
  reps: number | null
  seconds: number
  finished: boolean
  capped: boolean
  scaled: boolean
  /** Reps de chaque intervalle d'un Tabata. */
  intervals: number[]
}

export function wodScore(activity: ActivityView): WodScore {
  const { details, moving_seconds: seconds } = activity
  const plan = readPlan(details.plan)
  const rounds = roundDurations(activity)
  const done = rounds.length || count(details.count) || 0
  const extra = count(details.extra) ?? 0
  const intervals = numbers(details.reps)
  const target = targetMarks(plan)
  let reps = extra
  if (plan.type === 'tabata') reps = intervals.reduce((sum, value) => sum + value, 0)
  else if (isStepped(plan)) {
    for (const move of plan.moves.slice(0, done)) reps += move.unit === 'reps' ? (repsInRound(move, 0) ?? 0) : 0
  } else for (let round = 0; round < done; round += 1) reps += roundReps(plan, round)
  const counted = plan.type === 'tabata' ? intervals.length > 0 : roundReps(plan, 0) > 0
  return {
    plan,
    done,
    extra,
    reps: counted ? reps : null,
    seconds,
    finished: target !== null && done >= target,
    capped: details.capped === true,
    scaled: details.scaled === true,
    intervals,
  }
}

function roundsText({ plan, done, extra }: WodScore): string {
  const rounds = isStepped(plan) ? countLabel(done, 'étape', 'étapes') : countLabel(done, 'tour', 'tours')
  return extra > 0 ? `${rounds} + ${extra}` : rounds
}

/** Le chiffre du récap et sa légende. */
export function scoreHeadline(score: WodScore): { value: string; label: string } {
  const { plan, done, extra, seconds, intervals } = score
  if (plan.type === 'tabata' && intervals.length > 0) {
    return { value: String(Math.min(...intervals)), label: 'reps au plus faible' }
  }
  if (plan.type === 'tabata') return { value: String(intervalsDone(plan, seconds)), label: 'intervalles' }
  if (score.finished) return { value: formatClock(seconds), label: 'terminé' }
  if (done === 0 && extra === 0) return { value: formatClock(seconds), label: 'durée' }
  const unit = isStepped(plan) ? (done > 1 ? 'étapes' : 'étape') : done > 1 ? 'tours' : 'tour'
  return { value: String(done), label: extra > 0 ? `${unit} + ${extra}` : unit }
}

export function intervalsDone(plan: WodPlan, seconds: number): number {
  const { index, work } = intervalPhase(plan, seconds)
  const over = seconds >= (endSeconds(plan) ?? Infinity)
  return index + (over || !work ? 1 : 0)
}

export function wodSummary(activity: ActivityView): string {
  const score = wodScore(activity)
  const { plan, done, extra, seconds } = score
  const duration = formatActivityDuration(seconds)
  const title = plan.name || planLabel(plan)
  if (plan.type === 'tabata') {
    return score.intervals.length > 0
      ? `${plan.name || 'Tabata'} : ${Math.min(...score.intervals)} reps au plus faible`
      : `${plan.name || 'Tabata'} : ${countLabel(intervalsDone(plan, seconds), 'intervalle', 'intervalles')}`
  }
  if (score.finished) return `${title} : ${formatClock(seconds)}`
  const result = done > 0 || extra > 0 ? roundsText(score) : null
  if (plan.type === 'free') {
    const text = result ? `${result} en ${duration}` : duration
    return plan.name ? `${plan.name} : ${text}` : text
  }
  return result ? `${title} : ${result}` : `${title}, ${duration}`
}

/** Positif si `score` fait mieux. Compare dans l'ordre : fini, puis le chiffre du chrono. */
function scoreDifference(score: WodScore, other: WodScore): { by: number; unit: 'reps' | 'rounds' | 'seconds' | 'finish' } {
  if (score.finished !== other.finished) return { by: score.finished ? 1 : -1, unit: 'finish' }
  if (score.finished) return { by: other.seconds - score.seconds, unit: 'seconds' }
  if (score.intervals.length > 0 && other.intervals.length > 0) {
    const lowest = Math.min(...score.intervals) - Math.min(...other.intervals)
    return { by: lowest || (score.reps ?? 0) - (other.reps ?? 0), unit: 'reps' }
  }
  if (score.reps !== null && other.reps !== null) return { by: score.reps - other.reps, unit: 'reps' }
  const rounds = score.done - other.done
  return rounds === 0 ? { by: score.extra - other.extra, unit: 'reps' } : { by: rounds, unit: 'rounds' }
}

export type WodComparison<T> = {
  /** La dernière fois qu'on a fait ce WOD. */
  last: T
  title: string
  best: boolean
}

/** Même WOD, même version (prescrite ou adaptée), le plus récent d'abord. */
export function compareWod<T extends ActivityView>(activity: ActivityView, previous: readonly T[]): WodComparison<T> | null {
  const score = wodScore(activity)
  const key = planKey(score.plan)
  if (key === null) return null
  const measured = (item: WodScore) => item.finished || item.done > 0 || item.extra > 0 || item.intervals.length > 0
  if (!measured(score)) return null
  const same = previous.filter((item) => {
    const other = wodScore(item)
    return planKey(other.plan) === key && other.scaled === score.scaled && measured(other)
  })
  const last = same[0]
  if (!last) return null
  const { by, unit } = scoreDifference(score, wodScore(last))
  const size = Math.abs(by)
  const amount =
    unit === 'seconds'
      ? size < 60 ? `${size} s` : formatClock(size)
      : unit === 'rounds' ? countLabel(size, 'tour', 'tours') : countLabel(size, 'rep', 'reps')
  const title =
    by === 0
      ? 'Même score que la dernière fois'
      : unit === 'finish'
        ? by > 0 ? 'Cette fois, tu l’as fini' : 'La limite est tombée avant la fin'
        : `${amount} de ${unit === 'seconds' ? (by > 0 ? 'moins' : 'plus') : by > 0 ? 'plus' : 'moins'} que la dernière fois`
  return { last, title, best: by > 0 && same.every((item) => scoreDifference(score, wodScore(item)).by > 0) }
}

/** Repères « où t'es-tu arrêté » du tour inachevé : reps cumulées après chaque mouvement. */
export function stopPoints(plan: WodPlan, round: number): Array<{ reps: number; after: string | null }> {
  const points: Array<{ reps: number; after: string | null }> = [{ reps: 0, after: null }]
  for (const move of plan.moves) {
    const reps = move.unit === 'reps' ? repsInRound(move, round) : null
    if (reps) points.push({ reps: points.at(-1)!.reps + reps, after: move.name })
  }
  // Après le dernier mouvement, le tour serait fini.
  return points.slice(0, -1)
}
