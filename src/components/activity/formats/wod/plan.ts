/** Réglage d'un WOD : ce qu'on choisit avant de partir, relu tel quel dans l'historique. */
import { countLabel } from '@/lib/i18n/plural'

export const WOD_TYPES = ['amrap', 'fortime', 'emom', 'tabata', 'free'] as const
export type WodType = (typeof WOD_TYPES)[number]

export const MOVE_UNITS = ['reps', 'm', 'cal', 's'] as const
export type MoveUnit = (typeof MOVE_UNITS)[number]

export type WodMove = {
  name: string
  /** Une valeur pour tous les tours, ou une par tour (« 21-15-9 »). Vide : pas de quantité. */
  reps: number[]
  unit: MoveUnit
  kg: number | null
}

export type WodPlan = {
  type: WodType
  name: string
  /** AMRAP et EMOM. */
  minutes: number
  /** For time. */
  rounds: number
  /** For time : limite en minutes, facultative. */
  cap: number | null
  /** Tabata. */
  work: number
  rest: number
  sets: number
  /** EMOM. */
  interval: number
  moves: WodMove[]
}

export const LIMITS = {
  minutes: [1, 90],
  rounds: [1, 50],
  cap: [1, 180],
  work: [5, 600],
  rest: [0, 600],
  sets: [1, 60],
  interval: [10, 600],
} as const

export const MAX_MOVES = 20
export const MAX_NAME = 60
const MAX_REPS = 100_000
const MAX_KG = 500

const BASE: WodPlan = {
  type: 'amrap',
  name: '',
  minutes: 12,
  rounds: 3,
  cap: null,
  work: 20,
  rest: 10,
  sets: 8,
  interval: 60,
  moves: [],
}

const meters = (name: string, distance: number): WodMove => ({ name, reps: [distance], unit: 'm', kg: null })

/** Huit courses et huit stations, dans l'ordre officiel. Les charges dépendent de la catégorie. */
const STATIONS: WodMove[] = [
  meters('SkiErg', 1_000),
  meters('Traîneau poussé', 50),
  meters('Traîneau tiré', 50),
  meters('Burpees sautés', 80),
  meters('Rameur', 1_000),
  meters('Marche du fermier', 200),
  meters('Fentes lestées', 100),
  { name: 'Wall balls', reps: [100], unit: 'reps', kg: null },
].flatMap((station) => [meters('Course', 1_000), station as WodMove])

export function defaultPlan(sportKey: string): WodPlan {
  if (sportKey === 'hiit' || sportKey === 'jump_rope') return { ...BASE, type: 'tabata' }
  if (sportKey === 'hyrox') return { ...BASE, type: 'fortime', rounds: 1, moves: STATIONS }
  if (sportKey === 'circuit') return { ...BASE, type: 'fortime' }
  return BASE
}

function bounded(value: unknown, [min, max]: readonly [number, number], fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback
}

function parseMove(value: unknown): WodMove | null {
  const move = value as Partial<WodMove> | null
  if (typeof move?.name !== 'string') return null
  return {
    name: move.name.slice(0, MAX_NAME),
    reps: Array.isArray(move.reps)
      ? move.reps
          .filter((count) => typeof count === 'number' && count > 0 && count <= MAX_REPS)
          .slice(0, LIMITS.rounds[1])
      : [],
    unit: MOVE_UNITS.find((unit) => unit === move.unit) ?? 'reps',
    kg: typeof move.kg === 'number' && move.kg > 0 && move.kg <= MAX_KG ? move.kg : null,
  }
}

/** Réglage relu de l'appareil ou de la base ; ce qui est illisible reprend une valeur sûre. */
export function readPlan(value: unknown): WodPlan {
  const plan = (value ?? {}) as Partial<Record<keyof WodPlan, unknown>>
  return {
    type: WOD_TYPES.find((type) => type === plan.type) ?? 'free',
    name: typeof plan.name === 'string' ? plan.name.trim().slice(0, MAX_NAME) : '',
    minutes: bounded(plan.minutes, LIMITS.minutes, BASE.minutes),
    rounds: bounded(plan.rounds, LIMITS.rounds, BASE.rounds),
    cap: plan.cap == null ? null : bounded(plan.cap, LIMITS.cap, 15),
    work: bounded(plan.work, LIMITS.work, BASE.work),
    rest: bounded(plan.rest, LIMITS.rest, BASE.rest),
    sets: bounded(plan.sets, LIMITS.sets, BASE.sets),
    interval: bounded(plan.interval, LIMITS.interval, BASE.interval),
    moves: Array.isArray(plan.moves)
      ? plan.moves.slice(0, MAX_MOVES).flatMap((move) => parseMove(move) ?? [])
      : [],
  }
}

/** « 10 », « 21-15-9 » ; `null` si illisible, vide si rien n'est tapé. */
export function parseReps(text: string): number[] | null {
  const trimmed = text.trim()
  if (!trimmed) return []
  const values = trimmed.split(/\s*[-/ ]\s*/).map(Number)
  const valid = values.length <= LIMITS.rounds[1] && values.every((n) => Number.isInteger(n) && n > 0 && n <= MAX_REPS)
  return valid ? values : null
}

/** Tours prévus d'un For time : « 21-15-9 » en impose trois. */
export function plannedRounds(plan: WodPlan): number {
  const schemes = plan.moves.map((move) => move.reps.length).filter((length) => length > 1)
  return schemes.length > 0 ? Math.max(...schemes) : plan.rounds
}

/** Un seul tour et plusieurs mouvements : chaque appui valide un mouvement (chipper, stations). */
export function isStepped(plan: WodPlan): boolean {
  return plan.type === 'fortime' && plan.moves.length > 1 && plannedRounds(plan) === 1
}

/** Nombre d'appuis qui termine le WOD, ou `null` s'il se termine autrement. */
export function targetMarks(plan: WodPlan): number | null {
  if (plan.type !== 'fortime') return null
  return isStepped(plan) ? plan.moves.length : plannedRounds(plan)
}

/** Fin automatique, en secondes actives. Le dernier repos d'un Tabata ne sert à rien : il est ôté. */
export function endSeconds(plan: WodPlan): number | null {
  if (plan.type === 'amrap') return plan.minutes * 60
  if (plan.type === 'fortime') return plan.cap === null ? null : plan.cap * 60
  if (plan.type === 'tabata') return plan.sets * (plan.work + plan.rest) - plan.rest
  return null
}

export type IntervalPhase = { index: number; work: boolean; left: number }

export function intervalPhase(plan: WodPlan, seconds: number): IntervalPhase {
  const length = plan.work + plan.rest
  const index = Math.min(plan.sets - 1, Math.floor(seconds / length))
  const inside = Math.min(length, seconds - index * length)
  const work = inside < plan.work
  return { index, work, left: Math.max(0, (work ? plan.work : length) - inside) }
}

export function repsInRound(move: WodMove, round: number): number | null {
  return move.reps[round] ?? move.reps.at(-1) ?? null
}

/** Reps d'un tour ; mètres, calories et secondes n'en sont pas. */
export function roundReps(plan: WodPlan, round: number): number {
  return plan.moves.reduce(
    (sum, move) => sum + (move.unit === 'reps' ? (repsInRound(move, round) ?? 0) : 0),
    0,
  )
}

export function formatAmount(value: number | null, unit: MoveUnit): string {
  if (value === null) return ''
  const text = value.toLocaleString('fr-FR')
  return unit === 'reps' ? text : `${text} ${unit}`
}

export function moveText(move: WodMove, round: number): string {
  const amount = formatAmount(repsInRound(move, round), move.unit)
  // « 100 Wall balls », mais « SkiErg 1 000 m ».
  const parts = move.unit === 'reps' ? [amount, move.name] : [move.name, amount]
  return [...parts, move.kg ? `(${move.kg.toLocaleString('fr-FR')} kg)` : ''].filter(Boolean).join(' ')
}

export function planLabel(plan: WodPlan): string {
  switch (plan.type) {
    case 'amrap':
      return `AMRAP ${plan.minutes} min`
    case 'fortime':
      return isStepped(plan)
        ? `${countLabel(plan.moves.length, 'étape', 'étapes')} for time`
        : `${countLabel(plannedRounds(plan), 'tour', 'tours')} for time`
    case 'tabata':
      return `${plan.sets} × ${plan.work} s, repos ${plan.rest} s`
    case 'emom':
      return `EMOM ${plan.minutes} min`
    case 'free':
      return 'Libre'
  }
}

function plain(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Deux WOD de même clé se comparent. `null` : rien ne dit de quel WOD il s'agit. */
export function planKey(plan: WodPlan): string | null {
  const name = plain(plan.name)
  const settings = {
    amrap: [plan.minutes],
    fortime: [plannedRounds(plan), plan.cap],
    tabata: [plan.work, plan.rest, plan.sets],
    emom: [plan.minutes, plan.interval],
    free: [],
  }[plan.type]
  if (plan.moves.length > 0) {
    return JSON.stringify([plan.type, settings, plan.moves.map((move) => [plain(move.name), move.reps, move.unit, move.kg])])
  }
  return name ? JSON.stringify([plan.type, settings, name]) : null
}

export function planError(plan: WodPlan): string | null {
  return plan.moves.some((move) => !move.name.trim()) ? 'Donne un nom à chaque mouvement, ou retire-le.' : null
}
