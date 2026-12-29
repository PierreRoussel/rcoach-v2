import { formatActivityDuration } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'
import type { ActivityDraft, ActivityFields, ActivityResult, ActivityView } from '@/lib/activity/types'
import { countLabel, pluralWord } from '@/lib/i18n/plural'

/** Le seul geste noté pendant l'effort ; il dépend du sport. */
export type Gesture = 'climb' | 'golf' | 'count' | 'none'

type CountWords = { action: string; one: string; many: string; stat: string }
const COUNT_WORDS: Record<string, CountWords> = {
  skiing: { action: 'Descente', one: 'descente', many: 'descentes', stat: 'Descentes' },
  surfing: { action: 'Vague', one: 'vague', many: 'vagues', stat: 'Vagues' },
}
/** Sport ajouté à la main : la personne compte ce qu'elle veut. */
const OTHER_WORDS: CountWords = { action: 'Compter', one: 'au compteur', many: 'au compteur', stat: 'Compteur' }

export function countWords(sportKey: string): CountWords {
  return COUNT_WORDS[sportKey] ?? OTHER_WORDS
}

export function gestureOf(sportKey: string): Gesture {
  if (sportKey === 'climbing') return 'climb'
  if (sportKey === 'golf') return 'golf'
  return sportKey === 'other' || Object.hasOwn(COUNT_WORDS, sportKey) ? 'count' : 'none'
}

export const MAX_COUNT = 999
export const MAX_CLIMBS = 300
export const MAX_HOLES = 36
export const MAX_NOTE = 500

// ————— Escalade —————

/** Du plus facile au plus dur ; '' : sans cotation (salles à couleurs). */
export const GRADES = {
  bloc: ['', '3', '4', '5', '5+', '6A', '6A+', '6B', '6B+', '6C', '6C+', '7A', '7A+', '7B', '7B+', '7C', '7C+', '8A', '8A+', '8B', '8B+', '8C'],
  voie: ['', '3', '4a', '4b', '4c', '5a', '5b', '5c', '6a', '6a+', '6b', '6b+', '6c', '6c+', '7a', '7a+', '7b', '7b+', '7c', '7c+', '8a', '8a+', '8b', '8b+', '8c', '8c+', '9a'],
} as const
export const CLIMB_MODES = ['bloc', 'voie'] as const
export type ClimbMode = (typeof CLIMB_MODES)[number]
export type ClimbOutcome = 'flash' | 'top' | 'fail'
export type Climb = { mode: ClimbMode; grade: string; outcome: ClimbOutcome }

export const CLIMB = 'climb'
export const COUNT = 'count'
export const STROKE = 'stroke'
export const HOLE = 'hole'

const isMode = (value: unknown): value is ClimbMode => value === 'bloc' || value === 'voie'
export const gradeRank = (mode: ClimbMode, grade: string) => (GRADES[mode] as readonly string[]).indexOf(grade)

function readClimb(value: unknown): Climb[] {
  const { mode, grade, outcome } = (value ?? {}) as Record<string, unknown>
  if (!isMode(mode) || typeof grade !== 'string' || gradeRank(mode, grade) < 0) return []
  return outcome === 'flash' || outcome === 'top' || outcome === 'fail' ? [{ mode, grade, outcome }] : []
}

export type ClimbChoice = { mode: ClimbMode; grade: string }
const FIRST_GRADE: Record<ClimbMode, string> = { bloc: '5', voie: '5a' }

/** Cotation affichée : le dernier réglage, gardé avec la séance. */
export function climbChoice(fields: ActivityFields): ClimbChoice {
  const mode = isMode(fields.climbMode) ? fields.climbMode : 'bloc'
  const { climbGrade } = fields
  return {
    mode,
    grade: typeof climbGrade === 'string' && gradeRank(mode, climbGrade) >= 0 ? climbGrade : FIRST_GRADE[mode],
  }
}

export function stepGrade({ mode, grade }: ClimbChoice, delta: 1 | -1): string | null {
  return GRADES[mode][gradeRank(mode, grade) + delta] ?? null
}

export const isSent = (climb: Climb) => climb.outcome !== 'fail'

/** Mode le plus pratiqué de la séance. */
export function mainMode(climbs: readonly Climb[]): ClimbMode {
  const routes = climbs.filter((climb) => climb.mode === 'voie').length
  return routes * 2 > climbs.length ? 'voie' : 'bloc'
}

/** Plus dure cotation réussie dans un mode, `null` si aucune n'est connue. */
export function hardestGrade(climbs: readonly Climb[], mode: ClimbMode): string | null {
  const best = Math.max(0, ...climbs.flatMap((climb) => (climb.mode === mode && isSent(climb) ? [gradeRank(mode, climb.grade)] : [])))
  return best > 0 ? GRADES[mode][best]! : null
}

export type PyramidRow = { grade: string; sent: number; failed: number }

/** Une ligne par cotation essayée, la plus dure en haut. */
export function pyramid(climbs: readonly Climb[], mode: ClimbMode): PyramidRow[] {
  return [...GRADES[mode]].reverse().flatMap((grade) => {
    const tries = climbs.filter((climb) => climb.mode === mode && climb.grade === grade)
    const sent = tries.filter(isSent).length
    return tries.length > 0 ? [{ grade, sent, failed: tries.length - sent }] : []
  })
}

// ————— Lecture d'une séance, en direct ou enregistrée —————

export type FreeData = {
  climbs: Climb[]
  /** Coups par trou. */
  holes: number[]
  count: number | null
  strokes: number | null
  holeCount: number | null
  note: string
}

const whole = (value: unknown, max: number): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max ? value : null

export function freeData({ details }: Pick<ActivityView, 'details'>): FreeData {
  const climbs = Array.isArray(details.climbs) ? details.climbs.flatMap(readClimb) : []
  const holes = Array.isArray(details.holes) ? details.holes.flatMap((hole) => whole(hole, MAX_COUNT) ?? []) : []
  return {
    climbs,
    holes,
    count: climbs.length > 0 ? climbs.filter(isSent).length : whole(details.count, MAX_COUNT),
    strokes: holes.length > 0 ? holes.reduce((sum, hole) => sum + hole, 0) : whole(details.strokes, MAX_COUNT),
    holeCount: holes.length > 0 ? holes.length : whole(details.holeCount, MAX_HOLES),
    note: typeof details.note === 'string' ? details.note : '',
  }
}

export function draftClimbs(draft: ActivityDraft): Climb[] {
  return activityMarks(draft.events, CLIMB).flatMap(({ value }) => readClimb(value)).slice(0, MAX_CLIMBS)
}

export function draftCount(draft: ActivityDraft): number {
  return Math.min(MAX_COUNT, activityMarks(draft.events, COUNT).length)
}

/** Coups par trou ; le dernier est le trou en cours, éventuellement à zéro. */
export function draftHoles(draft: ActivityDraft): number[] {
  const holes = [0]
  for (const { kind } of activityMarks(draft.events)) {
    const last = holes.length - 1
    if (kind === STROKE) holes[last]! += 1
    else if (kind === HOLE && holes[last]! > 0 && holes.length < MAX_HOLES) holes.push(0)
  }
  return holes
}

/** Dernier geste noté, pour « Annuler ». */
export function lastGesture(draft: ActivityDraft): string | null {
  return activityMarks(draft.events).at(-1)?.kind ?? null
}

// ————— Saisie et enregistrement —————

function parseWhole(value: unknown, max: number): number | null {
  return typeof value === 'string' && /^\d+$/.test(value) ? whole(Number(value), max) : null
}

const filled = (value: unknown) => typeof value === 'string' && value !== ''

export function freeFieldsError(fields: ActivityFields): string | null {
  if (filled(fields.count) && parseWhole(fields.count, MAX_COUNT) === null) return `Indique un nombre entre 1 et ${MAX_COUNT}.`
  if (filled(fields.strokes) && parseWhole(fields.strokes, MAX_COUNT) === null) return `Indique un nombre de coups entre 1 et ${MAX_COUNT}.`
  if (filled(fields.holeCount) && parseWhole(fields.holeCount, MAX_HOLES) === null) return `Indique un nombre de trous entre 1 et ${MAX_HOLES}.`
  return null
}

export function buildFreeResult({ draft, fields }: { draft?: ActivityDraft; fields: ActivityFields }): ActivityResult {
  const note = typeof fields.note === 'string' ? fields.note.trim().slice(0, MAX_NOTE) : ''
  const climbs = draft ? draftClimbs(draft) : []
  const holes = draft ? draftHoles(draft).filter((strokes) => strokes > 0) : []
  const count = draft ? draftCount(draft) : parseWhole(fields.count, MAX_COUNT)
  const strokes = draft ? null : parseWhole(fields.strokes, MAX_COUNT)
  const holeCount = draft ? null : parseWhole(fields.holeCount, MAX_HOLES)
  return {
    details: {
      v: 1,
      ...(climbs.length > 0 ? { climbs } : {}),
      ...(holes.length > 0 ? { holes } : {}),
      ...(count ? { count } : {}),
      ...(strokes ? { strokes } : {}),
      ...(holeCount ? { holeCount } : {}),
      ...(note ? { note } : {}),
    },
  }
}

// ————— Textes —————

export function freeStats(activity: ActivityView): Array<{ label: string; value: string }> {
  const { climbs, count, strokes, holeCount } = freeData(activity)
  const gesture = gestureOf(activity.sport_key)
  if (gesture === 'golf') {
    return [
      ...(strokes ? [{ label: 'Coups', value: String(strokes) }] : []),
      ...(holeCount ? [{ label: 'Trous', value: String(holeCount) }] : []),
    ]
  }
  if (gesture === 'climb') {
    const hardest = hardestGrade(climbs, mainMode(climbs))
    return [
      ...(count === null ? [] : [{ label: pluralWord(count, 'Réussi'), value: String(count) }]),
      ...(hardest ? [{ label: 'Plus dur', value: hardest }] : []),
    ]
  }
  return gesture === 'count' && count ? [{ label: countWords(activity.sport_key).stat, value: String(count) }] : []
}

export function freeSummary(activity: ActivityView): string {
  const duration = formatActivityDuration(activity.moving_seconds)
  const { climbs, count, strokes, holeCount } = freeData(activity)
  const gesture = gestureOf(activity.sport_key)
  if (gesture === 'golf' && strokes) {
    return `${countLabel(strokes, 'coup')}${holeCount ? ` sur ${countLabel(holeCount, 'trou')}` : ''}, ${duration}`
  }
  if (gesture === 'climb' && count !== null) {
    const hardest = hardestGrade(climbs, mainMode(climbs))
    return `${countLabel(count, 'réussi')}${hardest ? ` jusqu’au ${hardest}` : ''}, ${duration}`
  }
  if (gesture === 'count' && count) {
    const { one, many } = countWords(activity.sport_key)
    return `${countLabel(count, one, many)}, ${duration}`
  }
  return duration
}

/** Un progrès par rapport à la fois d'avant, sinon rien : moins n'est pas un échec. */
export function freeProgress(activity: ActivityView, last: ActivityView | undefined): string | null {
  if (!last) return null
  const now = freeData(activity)
  const before = freeData(last)
  const gesture = gestureOf(activity.sport_key)
  if (gesture === 'golf') {
    if (!now.strokes || !before.strokes || !now.holeCount || now.holeCount !== before.holeCount) return null
    const fewer = before.strokes - now.strokes
    return fewer > 0 ? `${countLabel(fewer, 'coup')} de moins que la fois d’avant.` : null
  }
  if (gesture === 'none' || !now.count || !before.count) return null
  if (gesture === 'climb') {
    const mode = mainMode(now.climbs)
    const best = hardestGrade(now.climbs, mode)
    const previous = hardestGrade(before.climbs, mode)
    if (best && previous && gradeRank(mode, best) > gradeRank(mode, previous)) {
      return `${best} réussi, contre ${previous} la fois d’avant.`
    }
  }
  const more = now.count - before.count
  if (more <= 0) return null
  if (gesture === 'climb') return `${countLabel(more, 'réussite')} de plus que la fois d’avant.`
  if (activity.sport_key === 'other') return `${more} de plus que la fois d’avant.`
  const { one, many } = countWords(activity.sport_key)
  return `${countLabel(more, one, many)} de plus que la fois d’avant.`
}

// ————— Empreinte —————

export type Dot = { x: number; y: number; r: number; hollow: boolean }
export const MAX_DOTS = 54
const RING = 24

/** Taille relative (0 à 1) et forme de chaque geste. */
export type DotSpec = { size: number; hollow?: boolean }

export function climbDots(climbs: readonly Climb[]): DotSpec[] {
  const ranks = climbs.map(({ mode, grade }) => gradeRank(mode, grade) / (GRADES[mode].length - 1))
  const top = Math.max(...ranks, 0) || 1
  return climbs.map((climb, index) => ({ size: 0.55 + (0.45 * ranks[index]!) / top, hollow: !isSent(climb) }))
}

export const holeDots = (holes: readonly number[]): DotSpec[] => holes.map((strokes) => ({ size: Math.min(1, 0.4 + strokes / 12) }))
export const countDots = (count: number): DotSpec[] => Array.from({ length: Math.min(count, MAX_DOTS) }, () => ({ size: 0.8 }))

export function activityDots(activity: ActivityView): DotSpec[] {
  const { climbs, holes, count, holeCount } = freeData(activity)
  if (climbs.length > 0) return climbDots(climbs)
  if (holes.length > 0) return holeDots(holes)
  return countDots(count ?? holeCount ?? 0)
}

/** Place les points autour du disque, dans un carré de 200 ; une seconde couronne après 24. */
export function orbit(specs: readonly DotSpec[]): Dot[] {
  const shown = specs.slice(-MAX_DOTS)
  const double = shown.length > RING
  return shown.map(({ size, hollow = false }, index) => {
    const outer = index >= RING
    const slots = outer ? MAX_DOTS - RING : shown.length <= RING / 2 ? RING / 2 : RING
    const angle = ((outer ? index - RING : index) / slots) * Math.PI * 2 - Math.PI / 2
    const radius = outer ? 93 : double ? 77 : 84
    const full = double ? 6 : shown.length > RING / 2 ? 8.5 : 12
    return { x: 100 + radius * Math.cos(angle), y: 100 + radius * Math.sin(angle), r: full * size, hollow }
  })
}
