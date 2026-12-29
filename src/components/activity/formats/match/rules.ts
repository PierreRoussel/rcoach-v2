/** Règles du jeu : à partir des points touchés, dans l'ordre, tout le score se recalcule. */
export type Side = 'us' | 'them'
export type Score = { us: number; them: number }

export type SetsRules = {
  kind: 'sets'
  /** Ce que vaut un appui : un jeu (téléphone posé sur le banc) ou un point. */
  by: 'game' | 'point'
  deuce: 'advantage' | 'golden' | 'star'
  /** À un set partout : un vrai set ou un super tie-break en 10 points. */
  decider: 'set' | 'tiebreak'
  serve: Side | null
}
export type RallyRules = {
  kind: 'rally'
  target: number
  /** À ce score, un seul point d'écart suffit (badminton). */
  cap?: number
  /** Set décisif plus court, joué à `at` sets partout (volley). */
  decider?: { at: number; target: number }
}
export type GoalsRules = { kind: 'goals'; values: number[] }
export type RoundsRules = { kind: 'rounds'; work: number; rest: number; count: number }
export type MatchRules = SetsRules | RallyRules | GoalsRules | RoundsRules

export const isSide = (value: unknown): value is Side => value === 'us' || value === 'them'
export const other = (side: Side): Side => (side === 'us' ? 'them' : 'us')

const RALLY_TARGETS: Record<string, number[]> = {
  badminton: [21, 15, 11],
  squash: [11, 15],
  table_tennis: [11, 21],
  volleyball: [25, 21, 15],
}

export function rallyRules(sportKey: string, target: number): RallyRules {
  if (sportKey === 'badminton') {
    return { kind: 'rally', target, ...(target === 21 ? { cap: 30 } : target === 15 ? { cap: 21 } : {}) }
  }
  if (sportKey === 'volleyball' && target > 15) {
    return { kind: 'rally', target, decider: { at: target === 25 ? 2 : 1, target: 15 } }
  }
  return { kind: 'rally', target }
}

export const rallyTargets = (sportKey: string): number[] => RALLY_TARGETS[sportKey] ?? [11, 15, 21]

export function defaultRules(sportKey: string): MatchRules {
  switch (sportKey) {
    case 'padel':
    case 'tennis':
      return { kind: 'sets', by: 'game', deuce: 'advantage', decider: 'set', serve: null }
    case 'badminton':
    case 'squash':
    case 'table_tennis':
    case 'volleyball':
      return rallyRules(sportKey, rallyTargets(sportKey)[0]!)
    case 'boxing':
      return { kind: 'rounds', work: 180, rest: 60, count: 6 }
    case 'martial_arts':
      return { kind: 'rounds', work: 300, rest: 60, count: 5 }
    case 'basketball':
      return { kind: 'goals', values: [1, 2, 3] }
    case 'rugby':
      return { kind: 'goals', values: [2, 3, 5] }
    default:
      return { kind: 'goals', values: [1] }
  }
}

const oneOf = <T,>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback
const within = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback

export const ROUND_LIMITS = { work: [30, 1_800], rest: [0, 600], count: [1, 30] } as const

/** Réglage relu (appareil ou base) : ce qui est inconnu reprend la règle du sport. */
export function readRules(sportKey: string, value: unknown): MatchRules {
  const base = defaultRules(sportKey)
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  if (raw.kind !== base.kind) return base
  switch (base.kind) {
    case 'sets':
      return {
        kind: 'sets',
        by: oneOf(raw.by, ['game', 'point'] as const, base.by),
        deuce: oneOf(raw.deuce, ['advantage', 'golden', 'star'] as const, base.deuce),
        decider: oneOf(raw.decider, ['set', 'tiebreak'] as const, base.decider),
        serve: oneOf(raw.serve, ['us', 'them', null] as const, null),
      }
    case 'rally':
      return rallyRules(sportKey, oneOf(raw.target, rallyTargets(sportKey), base.target))
    case 'rounds':
      return {
        kind: 'rounds',
        work: within(raw.work, ...ROUND_LIMITS.work, base.work),
        rest: within(raw.rest, ...ROUND_LIMITS.rest, base.rest),
        count: within(raw.count, ...ROUND_LIMITS.count, base.count),
      }
    default:
      return base
  }
}

export type PlayedSet = Score & {
  /** Points du perdant au tie-break. */
  tiebreak?: number
  /** Super tie-break joué à la place d'un set. */
  short?: boolean
  winner: Side | null
  /** Secondes actives de fin. */
  end?: number
}
export type MatchState = {
  /** Le dernier est celui qu'on joue. */
  sets: PlayedSet[]
  setsWon: Score
  /** Points du jeu ou du tie-break en cours, déjà lisibles (« 40 », « Av »). */
  game: { us: string; them: string } | null
  serving: Side | null
  /** Le dernier point impose de changer de côté. */
  changeEnds: boolean
  /** Jeux (tennis, padel) ou points, dans l'ordre : le film du match. */
  units: Array<{ side: Side; set: number }>
  /** Jeux gagnés sur le service adverse, si le premier serveur est connu. */
  breaks: Score | null
}

const POINT_NAMES = ['0', '15', '30', '40']

function gameWinner({ us, them }: Score, deuce: SetsRules['deuce']): Side | null {
  const high = Math.max(us, them)
  const lead = Math.abs(us - them)
  const won =
    high >= 4 && (lead >= 2 || (deuce === 'golden' && lead === 1) || (deuce === 'star' && high === 6 && lead === 1))
  return won ? (us > them ? 'us' : 'them') : null
}

function gameLabels({ us, them }: Score): { us: string; them: string } {
  if (us >= 3 && them >= 3) {
    return { us: us > them ? 'Av' : '40', them: them > us ? 'Av' : '40' }
  }
  return { us: POINT_NAMES[us] ?? '40', them: POINT_NAMES[them] ?? '40' }
}

const leader = ({ us, them }: Score): Side | null => (us === them ? null : us > them ? 'us' : 'them')
const raceWinner = (score: Score, target: number, cap = Infinity): Side | null => {
  const high = Math.max(score.us, score.them)
  return high >= cap || (high >= target && Math.abs(score.us - score.them) >= 2) ? leader(score) : null
}
const setWinner = (score: Score): Side | null => (Math.max(score.us, score.them) === 7 ? leader(score) : raceWinner(score, 6))

export const SUPER_TIEBREAK = 10
export const isSuperTiebreak = (rules: MatchRules, won: Score) =>
  rules.kind === 'sets' && rules.decider === 'tiebreak' && won.us === 1 && won.them === 1
export const rallyTarget = (rules: RallyRules, won: Score) =>
  rules.decider && won.us === rules.decider.at && won.them === rules.decider.at ? rules.decider.target : rules.target

/** Rejoue tout le match. Un match gagné peut continuer : au padel, on joue jusqu'à la fin du créneau. */
export function playMatch(rules: SetsRules | RallyRules, points: readonly Side[], at: readonly number[] = []): MatchState {
  const sets: PlayedSet[] = [{ us: 0, them: 0, winner: null }]
  const setsWon: Score = { us: 0, them: 0 }
  const units: MatchState['units'] = []
  const breaks: Score = { us: 0, them: 0 }
  let game: Score = { us: 0, them: 0 }
  let gamesPlayed = 0
  let changeEnds = false
  const first = rules.kind === 'sets' ? rules.serve : null
  const gameServer = () => (first && gamesPlayed % 2 === 0 ? first : first && other(first))

  points.forEach((side, index) => {
    const set = sets.at(-1)!
    let winner: Side | null = null
    changeEnds = false
    if (rules.kind === 'rally') {
      set[side] += 1
      units.push({ side, set: sets.length - 1 })
      winner = raceWinner(set, rallyTarget(rules, setsWon), rules.cap)
      changeEnds = winner !== null
    } else if (isSuperTiebreak(rules, setsWon)) {
      set.short = true
      set[side] += 1
      units.push({ side, set: sets.length - 1 })
      changeEnds = (set.us + set.them) % 6 === 0
      winner = raceWinner(set, SUPER_TIEBREAK)
      if (winner) gamesPlayed += 1
    } else {
      const tiebreak = set.us === 6 && set.them === 6
      game[side] += 1
      const won = rules.by === 'game' ? side : tiebreak ? raceWinner(game, 7) : gameWinner(game, rules.deuce)
      if (won) {
        if (tiebreak && rules.by === 'point') set.tiebreak = Math.min(game.us, game.them)
        if (!tiebreak && first && gameServer() !== won) breaks[won] += 1
        set[won] += 1
        units.push({ side: won, set: sets.length - 1 })
        gamesPlayed += 1
        game = { us: 0, them: 0 }
        changeEnds = (set.us + set.them) % 2 === 1
        winner = setWinner(set)
      } else if (tiebreak) {
        changeEnds = (game.us + game.them) % 6 === 0
      }
    }
    if (winner) {
      set.winner = winner
      set.end = at[index]
      setsWon[winner] += 1
      sets.push({ us: 0, them: 0, winner: null })
    }
  })

  const current = sets.at(-1)!
  const superTiebreak = isSuperTiebreak(rules, setsWon)
  if (superTiebreak) current.short = true
  const inTiebreak = current.us === 6 && current.them === 6
  const racePoints = superTiebreak ? current.us + current.them : inTiebreak ? game.us + game.them : 0
  const server = gameServer()
  return {
    sets,
    setsWon,
    game:
      rules.kind !== 'sets' || rules.by !== 'point' || superTiebreak
        ? null
        : inTiebreak
          ? { us: String(game.us), them: String(game.them) }
          : gameLabels(game),
    // Au tie-break : un service, puis deux chacun.
    serving: server && Math.floor((racePoints + 1) / 2) % 2 === 1 ? other(server) : server,
    changeEnds,
    units,
    breaks: first ? breaks : null,
  }
}

/** Sets commencés : le set vide ouvert après une fin de set n'en est pas un. */
export const startedSets = (state: MatchState) => state.sets.filter((set) => set.us + set.them > 0)

/** Un score saisi à la main : ce set est-il allé au bout ? */
export function finishedSetWinner(rules: MatchRules, score: Score, won: Score): Side | null {
  if (rules.kind === 'sets') return isSuperTiebreak(rules, won) ? raceWinner(score, SUPER_TIEBREAK) : setWinner(score)
  if (rules.kind === 'rally') return raceWinner(score, rallyTarget(rules, won), rules.cap)
  return null
}

export function longestStreak(sides: readonly Side[], side: Side): number {
  let best = 0
  let run = 0
  for (const value of sides) {
    run = value === side ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** Préparation avant un round ajouté après la fin ; le premier round a le décompte de départ commun. */
export const ROUND_PREP = 10

export type RoundsState = {
  phase: 'prep' | 'work' | 'rest' | 'done'
  /** Round en cours, ou celui qui arrive. */
  round: number
  total: number
  left: number
  length: number
  /** Durée des rounds terminés. */
  finished: number[]
}

/**
 * Rounds déduits du temps actif : une pause ou une app tuée ne les décale pas.
 * `skips` : « Passer » touché ; `extras` : « Encore un round » touché.
 */
export function playRounds(
  rules: RoundsRules,
  seconds: number,
  skips: readonly number[] = [],
  extras: readonly number[] = [],
): RoundsState {
  const total = rules.count + extras.length
  const finished: number[] = []
  let cursor = 0
  let nextSkip = 0
  for (let round = 1; round <= total; round += 1) {
    const added = extras[round - rules.count - 1] ?? -1
    const late = added >= cursor
    if (late) cursor = added
    const phases = [
      { phase: late ? ('prep' as const) : ('rest' as const), length: late ? ROUND_PREP : round === 1 ? 0 : rules.rest },
      { phase: 'work' as const, length: rules.work },
    ]
    for (const { phase, length } of phases) {
      const planned = cursor + length
      // Chaque appui ne sert qu'une fois, même deux dans la même seconde.
      while (nextSkip < skips.length && skips[nextSkip]! < cursor) nextSkip += 1
      const skip = length > 0 ? skips[nextSkip] : undefined
      const skipped = skip !== undefined && skip < planned
      const end = skipped ? skip : planned
      if (skipped) nextSkip += 1
      if (seconds < end) return { phase, round, total, left: planned - seconds, length, finished }
      if (phase === 'work') finished.push(end - cursor)
      cursor = end
    }
  }
  return { phase: 'done', round: total, total, left: 0, length: 0, finished }
}
