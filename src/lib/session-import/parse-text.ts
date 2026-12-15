/**
 * Parseur de texte local (sans LLM, gratuit, hors ligne).
 * Couvre les notations courantes ; ce qu'il ne comprend pas part dans
 * `unparsed_lines`. L'extraction IA reste disponible en complément.
 */
import {
  applyLoadsToSets,
  emptySet,
  expandSetsNotation,
  parseDistanceToMeters,
  parseDurationToSeconds,
  parseLoadSpec,
  parseRepsSpec,
  parseTempo,
  repsSpecToSet,
  type LoadSpec,
} from '@/lib/session-import/parse-notation'
import type {
  ImportedBlock,
  ImportedExercise,
  ImportedSession,
  ImportedSet,
} from '@/lib/session-import/schema'

const SETS_PATTERN =
  /(\d+\s*(?:x|×|\*)\s*(?:\d+(?:\s*(?:-|–|à)\s*\d+)?\+?|amrap|max)|\d+\s*(?:séries?|series?|sets?|tours?)\s*(?:de|of|x)\s*(?:\d+(?:\s*(?:-|–|à)\s*\d+)?|amrap|max)(?:\s*(?:reps?|répétitions?|rép\.?))?|\b\d+(?:\s*\/\s*\d+){1,})/i

const SUPERSET_PREFIX = /^([A-Z])(\d)\s*[).:-]?\s+/
const BULLET_PREFIX = /^(?:[-•*·▪►→>]+|\d+[).]|[a-z][).])\s*/i
const WARMUP_PREFIX = /^(?:échauffement|echauffement|éch\.|ech\.|warm-?up|w)\s*[:-]\s*/i
const GLOBAL_REST = /^(?:repos|rest|récup(?:ération)?)\s*[:-]?\s*(.+?)(?:\s+entre.*)?$/i
const EMOM = /\bemom\b(?:\s*(\d+)\s*(?:min|')?)?/i

export function cleanImportText(raw: string) {
  return raw
    .replace(/[\u00a0\u202f\u2007]/g, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}]|[\u{2600}-\u{27BF}]|\u{FE0F}/gu, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .trim()
}

function parseLoads(text: string): LoadSpec[] {
  const loads: LoadSpec[] = []
  const multi = text.match(/@?\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)+)\s*(kg|lbs?)?/i)
  if (multi) {
    const unit = multi[2] ?? 'kg'
    for (const part of multi[1]!.split('/')) {
      const load = parseLoadSpec(`${part.trim()}${unit}`)
      if (load) loads.push(load)
    }
    return loads
  }

  const percent = text.match(/(\d+(?:[.,]\d+)?)\s*%/)
  if (percent) {
    const load = parseLoadSpec(`${percent[1]}%`)
    if (load) loads.push(load)
  }

  const weight =
    text.match(/@\s*(\d+(?:[.,]\d+)?)\s*(kg|lbs?)?/i) ??
    text.match(/(\d+(?:[.,]\d+)?)\s*(kg|lbs?)\b/i)
  if (weight) {
    const load = parseLoadSpec(`${weight[1]}${weight[2] ?? 'kg'}`)
    if (load) {
      if (loads[0]) loads[0] = { ...loads[0], weightKg: load.weightKg, unit: load.unit }
      else loads.push(load)
    }
  }

  return loads
}

function parseExtras(text: string): Partial<ImportedSet> & { notes: string[] } {
  const extras: Partial<ImportedSet> & { notes: string[] } = { notes: [] }

  const rpe = text.match(/\brpe\s*(\d+(?:[.,]5)?)/i)
  if (rpe) extras.target_rpe = Number.parseFloat(rpe[1]!.replace(',', '.'))

  const tempo = text.match(/\btempo\s*[:-]?\s*([0-9X](?:[\s\-/.]?[0-9X]){3})/i)
  if (tempo) extras.tempo = parseTempo(tempo[1]!)

  const rest = text.match(
    /\b(?:repos|rest|r[ée]cup)\s*[:-]?\s*(\d+\s*(?:[:'’]\s*\d{1,2}|min(?:utes?)?(?:\s*\d{1,2})?|s|sec|secondes?|")?)/i,
  )
  if (rest) {
    const seconds = parseDurationToSeconds(rest[1]!)
    if (seconds != null) extras.rest_seconds = Math.min(900, seconds)
  }

  for (const match of text.matchAll(/\(([^)]+)\)/g)) {
    extras.notes.push(match[1]!.trim())
  }

  return extras
}

function stripName(raw: string) {
  return raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[:–—-]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function isUnilateral(text: string) {
  return /(par (?:jambe|bras|côté|cote)|\/\s*(?:côté|cote|jambe|bras)|each side|per side|per leg)/i.test(
    text,
  )
}

type ParsedLine = {
  exercise: ImportedExercise
  supersetKey: string | null
  /** « pompes x10 » : reps sans nombre de séries, à fixer par « N boucles ». */
  roundsPending?: boolean
}

/** « 4 boucles », « 3 tours », « x4 rounds », « à faire 3 fois ». */
const ROUNDS_LINE =
  /^(?:[àa] faire\s+)?(?:x\s*)?(\d+)\s*(?:x\s*)?(?:boucles?|tours?|rounds?|circuits?|fois|séries?|series?)\b/i

/** « pompes x10 », « tractions ×5 », « gainage x30s », « squat 12 reps ». */
const REPS_ONLY = /(?:^|\s)(?:x|×)\s*(\d+(?:\s*(?:-|–|à)\s*\d+)?\+?)\s*(s|sec|secondes?)?\b|\b(\d+)\s*(?:reps?|rép(?:étition)?s?)\b/i
/** « 10 pompes », « 15 squats sautés ». */
const REPS_FIRST = /^(\d+)\s+([a-zà-ÿ].*)$/i

function parseRepsOnlyLine(line: string, warmup: boolean): ImportedExercise | null {
  let name: string | null = null
  let repsRaw: string | null = null
  let seconds = false
  let rest = ''

  const match = line.match(REPS_ONLY)
  if (match && match.index != null) {
    name = stripName(line.slice(0, match.index))
    repsRaw = match[1] ?? match[3] ?? null
    seconds = Boolean(match[2])
    rest = line.slice(match.index + match[0].length)
  } else {
    const first = line.match(REPS_FIRST)
    if (first) {
      repsRaw = first[1]!
      name = stripName(first[2]!)
    }
  }

  if (!name || !repsRaw || !/[a-zà-ÿ]/i.test(name)) return null
  const spec = parseRepsSpec(repsRaw)
  if (!spec) return null

  const extras = parseExtras(rest)
  const loads = parseLoads(rest.replace(/\brpe\s*\d+(?:[.,]5)?/i, ''))
  const set = seconds
    ? emptySet({ duration_seconds: spec.reps, set_type: warmup ? 'warmup' : 'normal' })
    : repsSpecToSet(spec, {
        set_type: warmup ? 'warmup' : 'normal',
        target_rpe: extras.target_rpe ?? null,
        tempo: extras.tempo ?? null,
      })
  return buildExercise(name, applyLoadsToSets([set], loads), line, extras.notes, extras.rest_seconds ?? null)
}

function buildExercise(
  rawName: string,
  sets: ImportedSet[],
  line: string,
  notes: string[],
  restSeconds: number | null,
): ImportedExercise {
  const unilateral = isUnilateral(line)
  const allNotes = [...notes]
  if (unilateral && !allNotes.some((note) => /côté|jambe|bras/i.test(note))) {
    allNotes.push('par côté')
  }

  return {
    raw_name: rawName,
    normalized_name_en: '',
    equipment_hint: null,
    unilateral,
    notes: allNotes.length > 0 ? allNotes.join(' · ') : null,
    rest_seconds: restSeconds,
    sets,
    confidence: { name: 'medium', values: 'high' },
    source_ref: line,
  }
}

function parseCardioLine(line: string, warmup: boolean): ImportedExercise | null {
  const duration = line.match(/^(\d+(?:[.,]\d+)?)\s*(min(?:utes?)?|'|h|s|sec)\s+(.+)$/i)
  if (duration) {
    const seconds = parseDurationToSeconds(`${duration[1]}${duration[2] === "'" ? 'min' : duration[2]}`)
    const rest = duration[3]!
    const zone = rest.match(/\b(zone\s*\d)\b/i)
    const name = stripName(rest.replace(/\bzone\s*\d\b/i, ''))
    if (!seconds || !name) return null
    return buildExercise(
      name,
      [emptySet({ duration_seconds: seconds, set_type: warmup ? 'warmup' : 'normal' })],
      line,
      zone ? [zone[1]!.toLowerCase()] : [],
      null,
    )
  }

  const distance = line.match(/^(\d+(?:[.,]\d+)?\s*(?:m|km|mi|miles?))\s+(.+)$/i)
  if (distance) {
    const meters = parseDistanceToMeters(distance[1]!)
    const name = stripName(distance[2]!)
    if (!meters || !name) return null
    return buildExercise(
      name,
      [emptySet({ distance_m: meters, set_type: warmup ? 'warmup' : 'normal' })],
      line,
      [],
      null,
    )
  }

  return null
}

function parseExerciseLine(rawLine: string): ParsedLine | null {
  let line = rawLine
  let supersetKey: string | null = null

  const superset = line.match(SUPERSET_PREFIX)
  if (superset) {
    supersetKey = superset[1]!
    line = line.slice(superset[0].length)
  } else {
    line = line.replace(BULLET_PREFIX, '')
  }

  const warmup = WARMUP_PREFIX.test(line)
  line = line.replace(WARMUP_PREFIX, '')

  const notation = line.match(SETS_PATTERN)
  if (!notation || notation.index == null) {
    const cardio = parseCardioLine(line, warmup)
    if (cardio) return { exercise: cardio, supersetKey }
    const repsOnly = parseRepsOnlyLine(line, warmup)
    return repsOnly ? { exercise: repsOnly, supersetKey, roundsPending: true } : null
  }

  const name = stripName(line.slice(0, notation.index))
  if (!name || !/[a-zà-ÿ]/i.test(name)) return null

  const specs = expandSetsNotation(notation[0])
  if (!specs || specs.length === 0) return null

  const after = line.slice(notation.index + notation[0].length)
  const extras = parseExtras(after)
  const loads = parseLoads(after.replace(/\brpe\s*\d+(?:[.,]5)?/i, ''))

  let sets = specs.map((spec) =>
    repsSpecToSet(spec, {
      set_type: warmup ? 'warmup' : spec.isAmrap && spec.reps == null ? 'failure' : 'normal',
      target_rpe: extras.target_rpe ?? null,
      tempo: extras.tempo ?? null,
    }),
  )
  sets = applyLoadsToSets(sets, loads)

  return {
    exercise: buildExercise(name, sets, rawLine, extras.notes, extras.rest_seconds ?? null),
    supersetKey,
  }
}

/**
 * « N boucles » fixe le nombre de séries des exercices « xN » voisins :
 * le bloc juste avant la ligne, sinon le bloc juste après.
 */
function applyRounds(
  events: Array<{ kind: 'block'; block: ImportedBlock } | { kind: 'rounds'; count: number }>,
) {
  const assigned = new Set<ImportedBlock>()
  events.forEach((event, index) => {
    if (event.kind !== 'rounds') return
    const before = events[index - 1]
    const after = events[index + 1]
    const target =
      before?.kind === 'block' && !assigned.has(before.block)
        ? before.block
        : after?.kind === 'block' && !assigned.has(after.block)
          ? after.block
          : null
    if (!target) return
    assigned.add(target)
    for (const exercise of target.exercises) {
      const template = exercise.sets[0]
      if (!template) continue
      exercise.sets = Array.from({ length: event.count }, () => ({ ...template }))
    }
  })
}

export function parseSessionText(raw: string): ImportedSession {
  const lines = cleanImportText(raw).split('\n').filter(Boolean)
  const blocks: ImportedBlock[] = []
  const unparsed: string[] = []
  let title: string | null = null
  let globalRest: number | null = null
  let sessionMode = 'circuit' as ImportedSession['session_mode']
  let emomTotalMinutes: number | null = null
  let currentSupersetKey: string | null = null
  let pendingJoin = false
  /** Blocs « xN » sans séries, et lignes « N boucles », dans l'ordre de lecture. */
  const roundsEvents: Array<{ kind: 'block'; block: ImportedBlock } | { kind: 'rounds'; count: number }> = []
  let openRoundsBlock: ImportedBlock | null = null

  lines.forEach((line, index) => {
    const rounds = line.match(ROUNDS_LINE)
    if (rounds && !SETS_PATTERN.test(line)) {
      roundsEvents.push({ kind: 'rounds', count: Math.min(20, Number(rounds[1])) })
      openRoundsBlock = null
      return
    }

    const emom = line.match(EMOM)
    if (emom && !SETS_PATTERN.test(line)) {
      sessionMode = 'emom'
      if (emom[1]) emomTotalMinutes = Number(emom[1])
      return
    }

    const rest = line.match(GLOBAL_REST)
    if (rest && !SETS_PATTERN.test(line)) {
      const seconds = parseDurationToSeconds(rest[1]!.replace(/\s*(?:entre|between).*/i, ''))
      if (seconds != null) {
        globalRest = Math.min(900, seconds)
        return
      }
    }

    if (/^(?:ss|superset|super-set)\s*[:-]?$/i.test(line)) {
      pendingJoin = true
      currentSupersetKey = null
      return
    }

    const parts = line.split(/\s+\+\s+/)
    const parsedParts = parts.map(parseExerciseLine)
    if (parsedParts.every(Boolean)) {
      const parsed = parsedParts as ParsedLine[]
      const exercises = parsed.map((item) => item.exercise)
      const key = parsed[0]!.supersetKey

      if (parsed.every((item) => item.roundsPending) && !key) {
        // Exercices enchaînés sans nombre de séries : un même bloc (circuit / superset).
        if (openRoundsBlock) {
          openRoundsBlock.exercises.push(...exercises)
        } else {
          openRoundsBlock = { kind: 'superset', exercises }
          blocks.push(openRoundsBlock)
          roundsEvents.push({ kind: 'block', block: openRoundsBlock })
        }
        currentSupersetKey = null
        return
      }
      openRoundsBlock = null

      const last = blocks.at(-1)
      if (parts.length > 1) {
        blocks.push({ kind: 'superset', exercises })
      } else if (key && key === currentSupersetKey && last) {
        last.kind = 'superset'
        last.exercises.push(...exercises)
      } else if (pendingJoin && last && last.kind === 'superset') {
        last.exercises.push(...exercises)
      } else {
        blocks.push({ kind: pendingJoin ? 'superset' : 'single', exercises })
      }
      currentSupersetKey = key
      return
    }

    pendingJoin = false
    currentSupersetKey = null
    openRoundsBlock = null
    if (index === 0 && !title && line.length <= 120) {
      title = line.replace(/[:\s]+$/, '')
      return
    }

    unparsed.push(line)
  })

  applyRounds(roundsEvents)

  // Un « bloc » superset d'un seul exercice redevient simple.
  for (const block of blocks) {
    if (block.exercises.length < 2) block.kind = 'single'
  }

  return {
    title,
    program_title: null,
    session_mode: sessionMode,
    emom_interval_seconds: sessionMode === 'emom' ? 60 : null,
    emom_total_minutes: emomTotalMinutes,
    global_rest_seconds: globalRest,
    blocks,
    unparsed_lines: unparsed,
    language: 'fr',
  }
}
