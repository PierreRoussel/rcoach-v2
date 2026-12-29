import type { FieldsContext } from '@/components/activity/formats/contract'
import {
  defaultRules,
  finishedSetWinner,
  isSide,
  playMatch,
  playRounds,
  readRules,
  startedSets,
  type MatchRules,
  type RoundsRules,
  type Score,
  type Side,
} from '@/components/activity/formats/match/rules'
import { formatActivityDuration } from '@/lib/activity/format'
import { activeSeconds, activityEndedAt, activityMarks } from '@/lib/activity/session'
import type { ActivityDraft, ActivityFields, ActivityResult, ActivityView } from '@/lib/activity/types'
import { countLabel } from '@/lib/i18n/plural'

/** Repères du journal. */
export const POINT = 'point'
export const MINE = 'mine'
export const SKIP = 'skip'
export const EXTRA = 'extra'

export type Mine = 'goal' | 'assist'
export type MatchResult = 'win' | 'loss' | 'draw'
export const BOUT_TYPES = { technique: 'Technique', sparring: 'Sparring', fight: 'Combat' } as const
export type BoutType = keyof typeof BOUT_TYPES
export const RESULT_LABELS: Record<MatchResult, string> = { win: 'Victoire', loss: 'Défaite', draw: 'Égalité' }

export const MAX_SETS = 5
export const MAX_NAME = 60

type Tap = { side: Side; value: number; t: number }

export function draftTaps(draft: ActivityDraft): Tap[] {
  return activityMarks(draft.events, POINT).flatMap(({ value, t }) => {
    if (isSide(value)) return [{ side: value, value: 1, t }]
    const tap = (value ?? {}) as { side?: unknown; value?: unknown }
    return isSide(tap.side) && typeof tap.value === 'number' ? [{ side: tap.side, value: tap.value, t }] : []
  })
}

/** Points de l'athlète : numéro du point de l'équipe → but ou passe ; le dernier choix l'emporte. */
export function draftMine(draft: ActivityDraft): Map<number, Mine> {
  const mine = new Map<number, Mine>()
  const taps = draftTaps(draft)
  for (const { value } of activityMarks(draft.events, MINE)) {
    const { point, what } = (value ?? {}) as { point?: unknown; what?: unknown }
    if (typeof point !== 'number') continue
    if ((what === 'goal' || what === 'assist') && taps[point]?.side === 'us') mine.set(point, what)
    else mine.delete(point)
  }
  return mine
}

/** Annule le dernier point ; la part de l'athlète part avec le but qu'elle décrit. */
export function undoPoint(draft: ActivityDraft, undoMark: (kind: string) => void) {
  const last = draftTaps(draft).length - 1
  for (const { value } of activityMarks(draft.events, MINE)) {
    if ((value as { point?: unknown } | undefined)?.point === last) undoMark(MINE)
  }
  undoMark(POINT)
}

export const draftRules = (draft: ActivityDraft): MatchRules => readRules(draft.sportKey, draft.setup)

export function sumTaps(taps: readonly Pick<Tap, 'side' | 'value'>[]): Score {
  const score: Score = { us: 0, them: 0 }
  for (const { side, value } of taps) score[side] += value
  return score
}

export function draftRounds(draft: ActivityDraft, rules: RoundsRules, seconds: number) {
  const times = (kind: string) => activityMarks(draft.events, kind).map(({ t }) => t)
  return playRounds(rules, seconds, times(SKIP), times(EXTRA))
}

/* ------------------------------------------------------------------ Saisie */

export type ScoreRow = [us: string, them: string]
export type MatchFields = {
  score: ScoreRow[]
  goals: string
  assists: string
  rounds: string
  type: BoutType | null
  result: MatchResult | null
  partner: string
  against: string
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const isRow = (row: unknown): row is ScoreRow => Array.isArray(row) && row.length === 2 && row.every((cell) => typeof cell === 'string')
const keyOf = <T extends object>(labels: T, value: unknown): keyof T | null =>
  typeof value === 'string' && Object.hasOwn(labels, value) ? (value as keyof T) : null

function countedScore(draft: ActivityDraft, rules: MatchRules): Score[] {
  const taps = draftTaps(draft)
  if (taps.length === 0 || rules.kind === 'rounds') return []
  if (rules.kind === 'goals') return [sumTaps(taps)]
  return startedSets(playMatch(rules, taps.map(({ side }) => side)))
}

/** Ce qui a été compté en direct préremplit la saisie ; ce que la personne tape l'emporte. */
export function matchFields(fields: ActivityFields, { sportKey, draft }: FieldsContext): MatchFields {
  const rules = draft ? draftRules(draft) : defaultRules(sportKey)
  const score = draft ? countedScore(draft, rules).map(({ us, them }): ScoreRow => [String(us), String(them)]) : []
  const taps = draft ? draftTaps(draft) : []
  const mine = draft ? [...draftMine(draft)] : []
  const count = (what: Mine) => {
    const total = mine.reduce((sum, [point, kind]) => (kind === what ? sum + (what === 'goal' ? taps[point]!.value : 1) : sum), 0)
    return total > 0 ? String(total) : ''
  }
  const done =
    draft && rules.kind === 'rounds'
      ? draftRounds(draft, rules, activeSeconds(draft.events, activityEndedAt(draft.events))).finished.length
      : 0
  return {
    score: Array.isArray(fields.score) && fields.score.every(isRow) ? fields.score : score.length > 0 ? score : [['', '']],
    goals: typeof fields.goals === 'string' ? fields.goals : count('goal'),
    assists: typeof fields.assists === 'string' ? fields.assists : count('assist'),
    rounds: typeof fields.rounds === 'string' ? fields.rounds : done > 0 ? String(done) : '',
    type: keyOf(BOUT_TYPES, fields.type),
    result: keyOf(RESULT_LABELS, fields.result),
    partner: text(fields.partner),
    against: text(fields.against),
  }
}

export function parseCount(value: string): number | null {
  return /^\s*\d{1,3}\s*$/.test(value) ? Number(value) : null
}

export function matchFieldsError(fields: ActivityFields, context: FieldsContext): string | null {
  const { score } = matchFields(fields, context)
  return score.some(([us, them]) => (parseCount(us) === null) !== (parseCount(them) === null))
    ? 'Indique les deux scores.'
    : null
}

/* ----------------------------------------------------------- Enregistrement */

const resultOf = ({ us, them }: Score): MatchResult => (us === them ? 'draw' : us > them ? 'win' : 'loss')

/** Sets gagnés : un set interrompu ne compte que si aucun n'est allé au bout. */
export function setsScore(rules: MatchRules, sets: readonly Score[]): Score {
  const finished: Score = { us: 0, them: 0 }
  const leading: Score = { us: 0, them: 0 }
  for (const set of sets) {
    const winner = finishedSetWinner(rules, set, finished)
    if (winner) finished[winner] += 1
    if (set.us !== set.them) leading[set.us > set.them ? 'us' : 'them'] += 1
  }
  return finished.us + finished.them > 0 ? finished : leading
}

export function buildMatchResult({ sportKey, draft, fields }: FieldsContext & { fields: ActivityFields }): ActivityResult {
  const rules = draft ? draftRules(draft) : defaultRules(sportKey)
  const input = matchFields(fields, { sportKey, draft })
  const names = {
    ...(input.partner.trim() ? { partner: input.partner.trim().slice(0, MAX_NAME) } : {}),
    ...(input.against.trim() ? { against: input.against.trim().slice(0, MAX_NAME) } : {}),
  }
  if (rules.kind === 'rounds') {
    const seconds = draft ? draftRounds(draft, rules, activeSeconds(draft.events, activityEndedAt(draft.events))).finished : []
    const done = parseCount(input.rounds) ?? 0
    return {
      details: {
        v: 2,
        rules,
        ...(done > 0 ? { rounds: done } : {}),
        ...(done > 0 && seconds.length === done ? { roundSeconds: seconds } : {}),
        ...(input.type ? { type: input.type } : {}),
        ...(input.type === 'fight' && input.result ? { result: input.result } : {}),
        ...names,
      },
    }
  }

  const taps = draft ? draftTaps(draft) : []
  const rows = input.score.flatMap(([left, right]): Score[] => {
    const us = parseCount(left)
    const them = parseCount(right)
    return us === null || them === null ? [] : [{ us, them }]
  })
  const isSets = rules.kind !== 'goals'
  const score = rows.length === 0 ? null : isSets ? setsScore(rules, rows) : rows[0]!
  const goals = parseCount(input.goals)
  const assists = parseCount(input.assists)
  return {
    details: {
      v: 2,
      rules,
      ...(taps.length > 0 ? { points: taps.map(({ side }) => side), at: taps.map(({ t }) => t) } : {}),
      ...(taps.some(({ value }) => value !== 1) ? { values: taps.map(({ value }) => value) } : {}),
      ...(score ? { score, result: resultOf(score) } : {}),
      ...(isSets && rows.length > 0 ? { sets: rows.map(({ us, them }) => [us, them]) } : {}),
      ...(!isSets && goals ? { goals } : {}),
      ...(!isSets && assists ? { assists } : {}),
      ...names,
    },
  }
}

/* ----------------------------------------------------------------- Relecture */

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
const counts = (value: unknown) => (Array.isArray(value) && value.every(isCount) ? (value as number[]) : [])

/** Séance relue : tout ce qui est absent ou abîmé vaut vide. */
export function readMatch({ sport_key, details }: Pick<ActivityView, 'sport_key' | 'details'>) {
  const score = (details.score ?? {}) as { us?: unknown; them?: unknown }
  return {
    rules: readRules(sport_key, details.rules),
    points: Array.isArray(details.points) ? details.points.filter(isSide) : [],
    at: counts(details.at),
    sets: (Array.isArray(details.sets) ? details.sets : []).flatMap((set: unknown): Score[] => {
      const [us, them] = counts(set)
      return us === undefined || them === undefined ? [] : [{ us, them }]
    }),
    score: isCount(score.us) && isCount(score.them) ? { us: score.us, them: score.them } : null,
    result: keyOf(RESULT_LABELS, details.result),
    goals: isCount(details.goals) ? details.goals : 0,
    assists: isCount(details.assists) ? details.assists : 0,
    rounds: isCount(details.rounds) ? details.rounds : 0,
    roundSeconds: counts(details.roundSeconds),
    type: keyOf(BOUT_TYPES, details.type),
    partner: text(details.partner),
    against: text(details.against),
  }
}
export type ReadMatch = ReturnType<typeof readMatch>

/** « 6-4 3-6 7-5 », « 3 à 1 », « 6 rounds ». */
export function scoreText(match: ReadMatch): string | null {
  if (match.rounds > 0) return countLabel(match.rounds, 'round')
  if (match.sets.length > 0) return match.sets.map(({ us, them }) => `${us}-${them}`).join(' ')
  return match.score ? `${match.score.us} à ${match.score.them}` : null
}

export function resultText(match: ReadMatch): string | null {
  if (match.result === 'draw' && match.sets.length > 0) {
    return match.score?.us === 1 ? 'Un set partout' : 'Sets à égalité'
  }
  return match.result ? RESULT_LABELS[match.result] : null
}

export function matchSummary(activity: ActivityView): string {
  const match = readMatch(activity)
  const score = scoreText(match)
  const duration = formatActivityDuration(activity.moving_seconds)
  if (!score) return duration
  const result = match.result && match.result !== 'draw' ? `${RESULT_LABELS[match.result]} ` : ''
  return `${result}${score}, ${duration}`
}

const sameName = (value: string) =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Forme récente, du plus ancien au plus récent, et bilan contre le même adversaire. */
export function matchForm(activity: ActivityView, previous: readonly ActivityView[]) {
  const current = readMatch(activity)
  const all = [current, ...previous.map(readMatch)].filter(({ result }) => result !== null)
  const rivals = current.against ? all.filter(({ against }) => sameName(against) === sameName(current.against)) : []
  const tally = (matches: ReadMatch[], result: MatchResult) => matches.filter((match) => match.result === result).length
  return {
    recent: current.result ? all.slice(0, 5).map(({ result }) => result!).reverse() : [],
    against:
      current.result && rivals.length > 1 ? { name: current.against, wins: tally(rivals, 'win'), losses: tally(rivals, 'loss') } : null,
  }
}

/** Le film n'est exact que si le score n'a pas été corrigé à la main. */
export function isCorrected(match: ReadMatch): boolean {
  if (match.points.length === 0) return false
  if (match.rules.kind !== 'sets' && match.rules.kind !== 'rally') return false
  const played = startedSets(playMatch(match.rules, match.points))
  return played.map(({ us, them }) => `${us}-${them}`).join(' ') !== scoreText(match)
}
