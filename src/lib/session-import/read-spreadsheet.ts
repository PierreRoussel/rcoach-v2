/**
 * Lecture Excel / CSV côté client (jamais de macro exécutée) et gabarit RCoach.
 * - Gabarit RCoach reconnu → mapping déterministe, sans LLM, hors ligne.
 * - Sinon → tableau Markdown envoyé à l'extraction IA.
 */
import Papa from 'papaparse'

import {
  applyLoadsToSets,
  expandSetsNotation,
  parseDistanceToMeters,
  parseDurationToSeconds,
  parseLoadSpec,
  parseRepsSpec,
  parseTempo,
  repsSpecToSet,
  type LoadSpec,
  type RepsSpec,
} from '@/lib/session-import/parse-notation'
import {
  IMPORT_MAX_FILE_BYTES,
  type ImportedBlock,
  type ImportedExercise,
  type ImportedSession,
} from '@/lib/session-import/schema'

export type SpreadsheetSheet = {
  name: string
  rows: string[][]
}

export class SpreadsheetImportError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SpreadsheetImportError'
  }
}

export const SPREADSHEET_ACCEPT = '.xlsx,.csv,text/csv'

function extensionOf(name: string) {
  return name.toLowerCase().split('.').pop() ?? ''
}

export function assertSpreadsheetFile(file: { name: string; size: number }) {
  const extension = extensionOf(file.name)
  if (extension === 'xlsm') {
    throw new SpreadsheetImportError(
      'Les fichiers avec macros (.xlsm) ne sont pas acceptés. Enregistrez-le en .xlsx.',
    )
  }
  if (extension === 'xls') {
    throw new SpreadsheetImportError(
      'Ancien format .xls non pris en charge : enregistrez le fichier en .xlsx ou .csv.',
    )
  }
  if (extension !== 'xlsx' && extension !== 'csv') {
    throw new SpreadsheetImportError('Format accepté : .xlsx ou .csv.')
  }
  if (file.size > IMPORT_MAX_FILE_BYTES) {
    throw new SpreadsheetImportError('Fichier trop lourd : 2 Mo au maximum.')
  }
}

function cellToString(value: unknown): string {
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value).replace(/\s+/g, ' ').trim()
}

export function normalizeRows(rows: unknown[][]): string[][] {
  const cleaned = rows.map((row) => row.map(cellToString))
  const width = Math.max(0, ...cleaned.map((row) => row.length))
  return cleaned
    .map((row) => Array.from({ length: width }, (_, index) => row[index] ?? ''))
    .filter((row, index, all) => {
      // garde les lignes vides isolées (séparateurs de séances), retire les doublons
      if (row.some(Boolean)) return true
      return index > 0 && all[index - 1]!.some(Boolean)
    })
}

export function parseCsvText(text: string): SpreadsheetSheet[] {
  const result = Papa.parse<string[]>(text.replace(/^\ufeff/, ''), {
    skipEmptyLines: false,
    delimiter: '',
  })
  return [{ name: 'CSV', rows: normalizeRows(result.data) }]
}

export async function readSpreadsheetFile(file: File): Promise<SpreadsheetSheet[]> {
  assertSpreadsheetFile(file)

  if (extensionOf(file.name) === 'csv') {
    return parseCsvText(await file.text())
  }

  try {
    const { default: readExcelFile } = await import('read-excel-file/universal')
    const sheets = await readExcelFile(await file.arrayBuffer(), { worker: false })
    return sheets
      .map((sheet) => ({ name: sheet.sheet, rows: normalizeRows(sheet.data as unknown[][]) }))
      .filter((sheet) => sheet.rows.length > 0)
  } catch {
    throw new SpreadsheetImportError(
      'Impossible de lire ce fichier (protégé par mot de passe ou corrompu ?).',
    )
  }
}

/** Tableau Markdown compact pour l'extraction IA (cellules fusionnées dépliées). */
export function rowsToMarkdown(rows: string[][]): string {
  const filled = forwardFillFirstColumn(rows).filter((row) => row.some(Boolean))
  if (filled.length === 0) return ''
  const escape = (cell: string) => cell.replace(/\|/g, '\\|')
  const [header, ...body] = filled
  const lines = [
    `| ${header!.map(escape).join(' | ')} |`,
    `| ${header!.map(() => '---').join(' | ')} |`,
    ...body.map((row) => `| ${row.map(escape).join(' | ')} |`),
  ]
  return lines.join('\n')
}

/** Cellules fusionnées verticalement : le nom d'exercice n'est que sur la 1re ligne. */
export function forwardFillFirstColumn(rows: string[][]): string[][] {
  let previous = ''
  return rows.map((row) => {
    if (!row.some(Boolean)) {
      previous = ''
      return row
    }
    if (!row[0] && previous && row.slice(1).some(Boolean)) {
      return [previous, ...row.slice(1)]
    }
    previous = row[0] ?? ''
    return row
  })
}

// ---------------------------------------------------------------------------
// Gabarit RCoach
// ---------------------------------------------------------------------------

export const RCOACH_TEMPLATE_HEADERS = [
  'Exercice',
  'Séries',
  'Reps',
  'Charge (kg)',
  'Repos (s)',
  'RPE',
  'Tempo',
  'Notes',
  'Superset',
] as const

type TemplateColumn =
  | 'exercise'
  | 'sets'
  | 'reps'
  | 'load'
  | 'rest'
  | 'rpe'
  | 'tempo'
  | 'notes'
  | 'superset'
  | 'duration'
  | 'distance'
  | 'percent'

const HEADER_ALIASES: Record<TemplateColumn, string[]> = {
  exercise: ['exercice', 'exercise', 'exercices'],
  sets: ['series', 'sets', 'nb series'],
  reps: ['reps', 'repetitions', 'rep'],
  load: ['charge kg', 'charge', 'poids', 'poids kg', 'weight', 'weight kg', 'kg'],
  rest: ['repos s', 'repos', 'rest', 'rest s', 'recup', 'recuperation'],
  rpe: ['rpe'],
  tempo: ['tempo'],
  notes: ['notes', 'note', 'consignes', 'commentaire', 'commentaires'],
  superset: ['superset', 'super set', 'ss'],
  duration: ['duree s', 'duree', 'duration', 'temps'],
  distance: ['distance m', 'distance'],
  percent: ['% 1rm', '1rm', 'pourcentage', 'intensite'],
}

export function normalizeHeader(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[()]/g, ' ')
    .replace(/[^a-z0-9% ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export type TemplateHeaderMap = Partial<Record<TemplateColumn, number>> & {
  rowIndex: number
}

/** Le gabarit est reconnu si Exercice + Séries + Reps sont présents sur une même ligne. */
export function detectRcoachTemplate(rows: string[][]): TemplateHeaderMap | null {
  for (let rowIndex = 0; rowIndex < Math.min(rows.length, 5); rowIndex += 1) {
    const map: TemplateHeaderMap = { rowIndex }
    rows[rowIndex]!.forEach((cell, columnIndex) => {
      const normalized = normalizeHeader(cell)
      for (const [column, aliases] of Object.entries(HEADER_ALIASES) as Array<
        [TemplateColumn, string[]]
      >) {
        if (map[column] == null && aliases.includes(normalized)) {
          map[column] = columnIndex
          return
        }
      }
    })
    if (map.exercise != null && map.sets != null && map.reps != null) {
      return map
    }
  }
  return null
}

function splitList(value: string) {
  return value
    .split(/\s*[/;]\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function parseLoadList(value: string): LoadSpec[] {
  return splitList(value)
    .map((part) => parseLoadSpec(/^\d+(?:[.,]\d+)?$/.test(part) ? `${part}kg` : part))
    .filter((load): load is LoadSpec => load != null)
}

function buildRepsSpecs(setsCell: string, repsCell: string): RepsSpec[] | null {
  const fromSets = expandSetsNotation(setsCell)
  if (fromSets) return fromSets

  const count = Number.parseInt(setsCell, 10)
  const list = splitList(repsCell)
  if (list.length > 1) {
    const specs = list.map(parseRepsSpec)
    if (specs.every(Boolean)) return specs as RepsSpec[]
  }

  const spec = parseRepsSpec(repsCell) ?? (repsCell ? null : { reps: null, repsMax: null, isAmrap: false })
  if (!spec) return null
  const total = Number.isFinite(count) && count > 0 ? count : 1
  return Array.from({ length: total }, () => ({ ...spec }))
}

export type TemplateRowsResult = {
  sessions: ImportedSession[]
  errors: string[]
}

/**
 * Lit un onglet au format gabarit RCoach. Une ligne = un exercice.
 * Une ligne vide ou une ligne avec seulement la 1re cellule remplie démarre une
 * nouvelle séance (titre = cette cellule).
 */
export function parseRcoachTemplateRows(
  rows: string[][],
  header: TemplateHeaderMap,
  defaultTitle: string | null = null,
): TemplateRowsResult {
  const sessions: ImportedSession[] = []
  const errors: string[] = []
  let current: ImportedSession | null = null
  let pendingTitle: string | null = defaultTitle
  const supersetBlocks = new Map<string, ImportedBlock>()

  const cell = (row: string[], column: TemplateColumn) => {
    const index = header[column]
    return index == null ? '' : (row[index] ?? '').trim()
  }

  const startSession = () => {
    current = {
      title: pendingTitle,
      program_title: null,
      session_mode: 'circuit',
      emom_interval_seconds: null,
      emom_total_minutes: null,
      global_rest_seconds: null,
      blocks: [],
      unparsed_lines: [],
      language: 'fr',
    }
    pendingTitle = null
    supersetBlocks.clear()
    sessions.push(current)
  }

  for (let index = header.rowIndex + 1; index < rows.length; index += 1) {
    const row = rows[index]!
    const filled = row.filter(Boolean)
    if (filled.length === 0) {
      if (current && (current as ImportedSession).blocks.length > 0) current = null
      continue
    }

    const name = cell(row, 'exercise')
    if (filled.length === 1 && name) {
      current = null
      pendingTitle = name
      continue
    }
    if (!name) continue

    if (!current) startSession()
    const session = current as unknown as ImportedSession

    const specs = buildRepsSpecs(cell(row, 'sets'), cell(row, 'reps'))
    if (!specs) {
      errors.push(`Ligne ${index + 1} : séries/reps illisibles (« ${cell(row, 'sets')} × ${cell(row, 'reps')} »).`)
      session.unparsed_lines.push(row.filter(Boolean).join(' | '))
      continue
    }

    const restSeconds = cell(row, 'rest') ? parseDurationToSeconds(cell(row, 'rest')) : null
    const rpe = Number.parseFloat(cell(row, 'rpe').replace(',', '.'))
    const tempo = cell(row, 'tempo') ? parseTempo(cell(row, 'tempo')) : null
    const duration = cell(row, 'duration') ? parseDurationToSeconds(cell(row, 'duration')) : null
    const distanceCell = cell(row, 'distance')
    const distance = distanceCell
      ? parseDistanceToMeters(/^\d+$/.test(distanceCell) ? `${distanceCell}m` : distanceCell)
      : null

    let sets = specs.map((spec) =>
      repsSpecToSet(spec, {
        set_type: spec.isAmrap && spec.reps == null ? 'failure' : 'normal',
        rest_seconds: restSeconds != null ? Math.min(900, restSeconds) : null,
        target_rpe: Number.isFinite(rpe) && rpe >= 1 && rpe <= 10 ? rpe : null,
        tempo,
        duration_seconds: duration,
        distance_m: distance,
      }),
    )
    const loads = [...parseLoadList(cell(row, 'load')), ...parseLoadList(cell(row, 'percent'))]
    sets = applyLoadsToSets(sets, loads)

    const notes = cell(row, 'notes')
    const exercise: ImportedExercise = {
      raw_name: name,
      normalized_name_en: '',
      equipment_hint: null,
      unilateral: /par (?:jambe|bras|côté)/i.test(notes),
      notes: notes || null,
      rest_seconds: restSeconds,
      sets,
      confidence: { name: 'medium', values: 'high' },
      source_ref: row.filter(Boolean).join(' | '),
    }

    const supersetKey = cell(row, 'superset').toUpperCase()
    const existing = supersetKey ? supersetBlocks.get(supersetKey) : undefined
    if (existing) {
      existing.kind = 'superset'
      existing.exercises.push(exercise)
      continue
    }

    const block: ImportedBlock = { kind: 'single', exercises: [exercise] }
    session.blocks.push(block)
    if (supersetKey) supersetBlocks.set(supersetKey, block)
  }

  return { sessions: sessions.filter((session) => session.blocks.length > 0), errors }
}

/** CSV du gabarit, téléchargeable depuis l'écran d'import (séparateur « ; » pour Excel FR). */
export function buildRcoachTemplateCsv(): string {
  const rows = [
    [...RCOACH_TEMPLATE_HEADERS],
    ['Squat', '4', '6-8', '100', '150', '8', '3110', 'Descente contrôlée', ''],
    ['Développé couché', '4', '8', '70/75/80/80', '120', '', '', '', ''],
    ['Tractions', '3', 'AMRAP', '', '90', '', '', '', 'A'],
    ['Pompes', '3', '15', '', '90', '', '', '', 'A'],
  ]
  return `\ufeff${rows.map((row) => row.join(';')).join('\r\n')}\r\n`
}
