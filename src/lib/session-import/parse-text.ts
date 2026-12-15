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
const EMOM = /\bemom\b(?:\s*(\d+)\s*(?:min|')?)?|^(?:toutes les|chaque|every)\s+minutes?\b(?:.*?(\d+)\s*(?:min|minutes|'))?|\botm\b(?:\s*(\d+))?/i
const REST_THEN_GLOBAL = /^(\d+(?:[.,]\d+)?\s*(?:min(?:utes?)?|mn|secondes?|secs?|sec|s|"|'')?(?:\s*\d{1,2})?)\s*(?:de\s*)?(?:repos|récup(?:ération)?|recup|rest)\b/i
const WARMUP_SECTION = /^(?:échauffement|echauffement|éch\.?|warm-?up|mise en route|activation)\s*:?$/i
const MAIN_SECTION =
  /^(?:corps de (?:la )?séance|séance|partie principale|travail|principal|bloc\s+\w+|finisher|retour au calme|cool-?down|étirements|force|hypertrophie|cardio|conditioning|metcon|wod)\s*:?$/i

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
    /\b(?:repos|rest|r[ée]cup)\s*[:-]?\s*(\d+(?:[.,]\d+)?\s*(?:[:'’]\s*\d{1,2}|(?:min(?:utes?)?|mn)(?:\s*\d{1,2})?|m\s*\d{1,2}|secondes?|secs?|sec|s|''|"|['’])?)/i,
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
  return /((?:par|chaque) (?:jambe|bras|côté|cote)|\/\s*(?:côté|cote|jambe|bras)|each side|per side|per leg)/i.test(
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

const DURATION_UNIT = String.raw`(?:min(?:utes?)?|mn|secondes?|secs?|sec|s|"|''|'|’)`
const DISTANCE_UNIT = String.raw`(?:km|m|mi|miles?)`
const NUMBER = String.raw`\d+(?:[.,]\d+)?`

/**
 * Ramène les écritures libres vers une forme canonique avant lecture :
 * « 4*8 » → « 4x8 », « 4 séries 8 reps » → « 4x8 », « à 80kg » → « @80kg »,
 * « RIR 2 » → « RPE 8 », « 2 min de repos » → « repos 2min », etc.
 */
export function normalizeExerciseLine(raw: string): string {
  let line = ` ${raw} `
  const rules: Array<[RegExp, string | ((...groups: string[]) => string)]> = [
    [/(\d)\s*[×*Xx]\s*(?=\d|max|amrap)/gi, '$1x'],
    [/\s(?:->|=>|→|:|\|)\s/g, ' '],
    [/\s[-–—]\s/g, ' '],
    // « // note » ou « - note » final → note entre parenthèses
    [/\s\/\/\s*(.+?)\s*$/, ' ($1) '],
    // pyramides « 12-10-8-6 », « 12,10,8 »
    [/(?<![\d.,])(\d+(?:\s*[-,]\s*\d+){2,})(?![\d.,]*\s*(?:kg|lb|%))/gi, (_m, list: string) =>
      list.replace(/\s*[-,]\s*/g, '/')],
    // « 4 séries 8 reps », « 4 séries de 8 répétitions », « 4 sets of 8 »
    [/(\d+)\s*(?:séries?|series?|sets?)\s*(?:de|of|x)?\s*(\d+(?:\s*(?:-|–|à)\s*\d+)?|max|amrap)(?:\s*(?:reps?|répétitions?|rép\.?))?/gi, '$1x$2'],
    // « 8 reps x 4 »
    [/(\d+)\s*(?:reps?|répétitions?)\s*x\s*(\d+)/gi, '$2x$1'],
    // fourchette « 4x8 à 10 »
    [/(\d+x\d+)\s*(?:à|a|to)\s*(\d+)(?![\d.,]*\s*(?:kg|lbs?|%))/gi, '$1-$2'],
    // charges
    [new RegExp(String.raw`\s(?:à|a|avec|with|at)\s*(${NUMBER})\s*(kg|lbs?)`, 'gi'), ' @$1$2'],
    [new RegExp(String.raw`\+\s*(${NUMBER})\s*(kg|lbs?)`, 'gi'), '@$1$2'],
    [/@?\s*(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s*)?(?:1\s*rm|rm|du max)?/gi, ' $1% '],
    // intensité
    [/\brir\s*(\d+)/gi, (_m, rir: string) => ` RPE ${Math.max(1, 10 - Number(rir))} `],
    [/@?\s*\brpe\s*(\d+(?:[.,]5)?)(?:\s*[-/]\s*\d+(?:[.,]5)?)?/gi, ' RPE $1 '],
    // tempo nu « 3-1-1-0 » ou « (3010) »
    [/\(\s*([0-9X](?:[\s\-/.]?[0-9X]){3})\s*\)/gi, ' tempo $1 '],
    // repos
    [new RegExp(String.raw`(${NUMBER}\s*${DURATION_UNIT}(?:\s*\d{1,2})?)\s*(?:de\s*)?(?:repos|récup(?:ération)?|recup|rest)`, 'gi'), ' repos $1 '],
    [/\s(?:r|récup(?:ération)?|recup|rest|repos)\s*[:=]?\s*(?=\d)/gi, ' repos '],
    // unilatéral
    [/\b(?:chaque|each)\s+(?:bras|jambe|côté|cote|side|leg|arm)\b/gi, ' par côté '],
  ]
  for (const [pattern, replacement] of rules) {
    line = line.replace(pattern, replacement as never)
  }
  return line.replace(/\s+/g, ' ').trim()
}

function setTypeFor(warmup: boolean, isAmrap: boolean, reps: number | null): ImportedSet['set_type'] {
  if (warmup) return 'warmup'
  return isAmrap && reps == null ? 'failure' : 'normal'
}

/** « Burpees 30s on / 30s off x8 », « 40" effort 20" récup 6 tours », « Tabata pompes ». */
function parseIntervalLine(line: string, warmup: boolean): ImportedExercise | null {
  const tabata = line.match(/^tabata\s+(.+)$/i) ?? line.match(/^(.+?)\s+(?:en\s+)?tabata$/i)
  if (tabata) {
    const name = stripName(tabata[1]!)
    const sets = Array.from({ length: 8 }, () =>
      emptySet({ duration_seconds: 20, rest_seconds: 10, set_type: warmup ? 'warmup' : 'normal' }),
    )
    return buildExercise(name, sets, line, ['tabata'], 10)
  }

  const interval = line.match(
    new RegExp(
      String.raw`^(.+?)\s+(${NUMBER}\s*${DURATION_UNIT})\s*(?:on|effort|travail|work)\s*\/?\s*(${NUMBER}\s*${DURATION_UNIT})\s*(?:off|repos|récup|recup|rest)\s*(?:x\s*(\d+)|(\d+)\s*(?:x|fois|tours?|rounds?|séries?))?$`,
      'i',
    ),
  )
  if (!interval) return null
  const work = parseDurationToSeconds(interval[2]!)
  const rest = parseDurationToSeconds(interval[3]!)
  const count = Number(interval[4] ?? interval[5] ?? 1)
  if (!work || rest == null) return null
  const sets = Array.from({ length: Math.min(20, count) }, () =>
    emptySet({ duration_seconds: work, rest_seconds: Math.min(900, rest), set_type: warmup ? 'warmup' : 'normal' }),
  )
  return buildExercise(stripName(interval[1]!), sets, line, [], Math.min(900, rest))
}

/** « 60kg x 5, 70kg x 5 » ou « 5x60kg, 5x70kg » : une série par élément. */
function parseLoadRepsList(line: string, warmup: boolean): ImportedExercise | null {
  const weightFirst = [...line.matchAll(new RegExp(String.raw`(${NUMBER})\s*(kg|lbs?)\s*x\s*(\d+)`, 'gi'))]
  const repsFirst = [...line.matchAll(new RegExp(String.raw`(?<![\d.,])(\d+)\s*x\s*(${NUMBER})\s*(kg|lbs?)`, 'gi'))]
  const matches =
    weightFirst.length >= 2
      ? weightFirst.map((m) => ({ index: m.index!, reps: m[3]!, load: `${m[1]}${m[2]}` }))
      : repsFirst.length >= 2
        ? repsFirst.map((m) => ({ index: m.index!, reps: m[1]!, load: `${m[2]}${m[3]}` }))
        : null
  if (!matches) return null

  const name = stripName(line.slice(0, matches[0]!.index))
  if (!name || !/[a-zà-ÿ]/i.test(name)) return null
  const sets = matches.map((match) =>
    applyLoadsToSets(
      [emptySet({ reps: Number(match.reps), set_type: warmup ? 'warmup' : 'normal' })],
      [parseLoadSpec(match.load)!],
    )[0]!,
  )
  return buildExercise(name, sets, line, [], null)
}

/** « SDT 1x5 140, 1x3 150 » : plusieurs groupes séries × reps, chacun avec sa charge. */
function parseMultiGroupLine(line: string, warmup: boolean): ImportedExercise | null {
  const groups = [...line.matchAll(/(?<![\d.,/])(\d+x\d+)(?![\d/])\s*@?\s*(\d+(?:[.,]\d+)?)?\s*(kg|lbs?)?\s*(?:,|;|puis|then|\/|$)/gi)]
  if (groups.length < 2) return null
  const name = stripName(line.slice(0, groups[0]!.index))
  if (!name || !/[a-zà-ÿ]/i.test(name)) return null
  const sets: ImportedSet[] = []
  for (const group of groups) {
    const specs = expandSetsNotation(group[1]!)
    if (!specs) return null
    const load = group[2] ? parseLoadSpec(`${group[2]}${group[3] ?? 'kg'}`) : null
    const groupSets = specs.map((spec) =>
      repsSpecToSet(spec, { set_type: setTypeFor(warmup, spec.isAmrap, spec.reps) }),
    )
    sets.push(...applyLoadsToSets(groupSets, load ? [load] : []))
  }
  return buildExercise(name, sets, line, [], null)
}

/** « Gainage 1 min 30 », « Course 5 km », « Vélo 20 min » (nom puis durée/distance). */
function parseNameThenAmountLine(line: string, warmup: boolean): ImportedExercise | null {
  const match = line.match(
    new RegExp(String.raw`^(.+?)\s+(${NUMBER}\s*(?:${DURATION_UNIT}(?:\s*\d{1,2})?|h|${DISTANCE_UNIT}))(?:\s+(.*))?$`, 'i'),
  )
  if (!match) return null
  const name = stripName(match[1]!)
  if (!name || !/[a-zà-ÿ]/i.test(name) || /\d/.test(name)) return null
  const amount = match[2]!
  const distance = /(?:km|mi|miles?|\dm|\sm)$/i.test(amount) ? parseDistanceToMeters(amount.replace(/(\d)\s*(?=[a-z])/i, '$1 ')) : null
  const duration = distance == null ? parseDurationToSeconds(amount.replace(/[’]/g, "'")) : null
  if (distance == null && duration == null) return null
  const trailing = match[3] ?? ''
  const zone = trailing.match(/\b(zone\s*\d)\b/i)
  return buildExercise(
    name,
    [emptySet({ distance_m: distance, duration_seconds: duration, set_type: warmup ? 'warmup' : 'normal' })],
    line,
    zone ? [zone[1]!.toLowerCase()] : [],
    null,
  )
}

function parseExerciseLine(rawLine: string, sectionWarmup = false): ParsedLine | null {
  let line = rawLine
  let supersetKey: string | null = null

  const superset = line.match(SUPERSET_PREFIX)
  if (superset) {
    supersetKey = superset[1]!
    line = line.slice(superset[0].length)
  } else {
    line = line.replace(BULLET_PREFIX, '')
  }

  const warmup = sectionWarmup || WARMUP_PREFIX.test(line)
  line = line.replace(WARMUP_PREFIX, '')
  const interval = parseIntervalLine(line, warmup)
  if (interval) return { exercise: interval, supersetKey }
  line = normalizeExerciseLine(line)

  const special =
    parseIntervalLine(line, warmup) ?? parseLoadRepsList(line, warmup) ?? parseMultiGroupLine(line, warmup)
  if (special) return { exercise: special, supersetKey }

  const notation = line.match(SETS_PATTERN)
  if (!notation || notation.index == null) {
    const cardio = parseCardioLine(line, warmup) ?? parseNameThenAmountLine(line, warmup)
    if (cardio) return { exercise: cardio, supersetKey }
    const repsOnly = parseRepsOnlyLine(line, warmup)
    return repsOnly ? { exercise: repsOnly, supersetKey, roundsPending: true } : null
  }

  let before = line.slice(0, notation.index)
  let after = line.slice(notation.index + notation[0].length)

  // Unité juste après les reps : « 3x45s », « 3 x 1min » (durée) ou « 6x200m » (distance).
  const unit = after.match(new RegExp(String.raw`^\s*(${DURATION_UNIT}|${DISTANCE_UNIT})(?![a-zà-ÿ])`, 'i'))
  const unitKind = unit
    ? new RegExp(String.raw`^${DISTANCE_UNIT}$`, 'i').test(unit[1]!) ? 'distance' : 'duration'
    : null
  if (unit) after = after.slice(unit[0].length)

  // Charge écrite avant la notation : « Squat 80kg 4x8 ».
  const loadBefore = before.match(new RegExp(String.raw`@?\s*(${NUMBER})\s*(kg|lbs?)\s*$`, 'i'))
  if (loadBefore) {
    before = before.slice(0, loadBefore.index)
    after = `${after} @${loadBefore[1]}${loadBefore[2]}`
  }

  let name = stripName(before)
  if (!name) {
    // Notation d'abord : « 4x8 squat @80kg ».
    const fromAfter = after.match(/^\s*([a-zà-ÿ][a-zà-ÿ' -]*?)(?=\s*(?:@|\d|\(|repos|rpe|tempo|$))/i)
    if (fromAfter) {
      name = stripName(fromAfter[1]!)
      after = after.slice(fromAfter.index! + fromAfter[0].length)
    }
  }
  if (!name || !/[a-zà-ÿ]/i.test(name)) return null

  const specs = expandSetsNotation(notation[0])
  if (!specs || specs.length === 0) return null

  const extras = parseExtras(after)
  const loads = parseLoads(
    after
      .replace(/\brpe\s*\d+(?:[.,]5)?/i, '')
      .replace(/\btempo\s*\S+/i, '')
      .replace(new RegExp(String.raw`\brepos\s*${NUMBER}\s*${DURATION_UNIT}?(?:\s*\d{1,2})?`, 'i'), ''),
  )

  let sets = specs.map((spec) => {
    const amount = spec.reps
    if (unitKind && amount != null) {
      const seconds = unitKind === 'duration' ? parseDurationToSeconds(`${amount}${unit![1]}`) : null
      const meters = unitKind === 'distance' ? parseDistanceToMeters(`${amount}${unit![1]}`) : null
      return emptySet({
        set_type: warmup ? 'warmup' : 'normal',
        duration_seconds: seconds,
        distance_m: meters,
        target_rpe: extras.target_rpe ?? null,
      })
    }
    return repsSpecToSet(spec, {
      set_type: setTypeFor(warmup, spec.isAmrap, spec.reps),
      target_rpe: extras.target_rpe ?? null,
      tempo: extras.tempo ?? null,
    })
  })
  sets = applyLoadsToSets(sets, loads)

  // Notes : parenthèses qui ne sont ni une charge ni un tempo.
  const notes = extras.notes.filter((note) => !new RegExp(String.raw`^@?\s*${NUMBER}\s*(?:kg|lbs?|%)$`, 'i').test(note))

  return {
    exercise: buildExercise(name, sets, rawLine, notes, extras.rest_seconds ?? null),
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
  let warmupSection = false

  lines.forEach((line, index) => {
    const rounds = line.match(ROUNDS_LINE)
    if (rounds && !SETS_PATTERN.test(line)) {
      roundsEvents.push({ kind: 'rounds', count: Math.min(20, Number(rounds[1])) })
      openRoundsBlock = null
      return
    }

    if (WARMUP_SECTION.test(line)) {
      warmupSection = true
      openRoundsBlock = null
      return
    }
    if (MAIN_SECTION.test(line)) {
      warmupSection = false
      openRoundsBlock = null
      return
    }

    const emom = line.match(EMOM)
    if (emom && !SETS_PATTERN.test(line)) {
      sessionMode = 'emom'
      const minutes = emom[1] ?? emom[2] ?? emom[3]
      if (minutes) emomTotalMinutes = Number(minutes)
      return
    }

    const restFirst = line.match(REST_THEN_GLOBAL)
    if (restFirst && !SETS_PATTERN.test(line)) {
      const seconds = parseDurationToSeconds(restFirst[1]!)
      if (seconds != null) {
        globalRest = Math.min(900, seconds)
        return
      }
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

    const ssPrefix = line.match(/^(?:ss|superset|super-set|bi-?set|tri-?set)\s*[:-]\s*(.+)$/i)
    const body = ssPrefix ? ssPrefix[1]! : line
    const parts = body.split(ssPrefix ? /\s+(?:\+|\/|&|et)\s+/i : /\s+(?:\+|&)\s+/)
    const parsedParts = parts.map((part) => parseExerciseLine(part, warmupSection))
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
      if (parts.length > 1 || ssPrefix) {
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
