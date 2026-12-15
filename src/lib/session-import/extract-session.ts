/**
 * Interface d'extraction : chaque source passe par un extracteur qui rend des
 * ImportedSession. Les extracteurs locaux (gabarit Excel, parseur texte) sont
 * gratuits et hors ligne ; l'extracteur IA (fonction session-import) est
 * interchangeable et peut être placé derrière un parseur gratuit.
 */
import type { NhostClient } from '@nhost/nhost-js'

import { postNhostFunction } from '@/lib/nhost/function-request'
import { parseSessionText } from '@/lib/session-import/parse-text'
import {
  detectRcoachTemplate,
  parseRcoachTemplateRows,
  rowsToMarkdown,
  type SpreadsheetSheet,
} from '@/lib/session-import/read-spreadsheet'
import {
  assertImportBounds,
  countImportedExercises,
  importedSessionListSchema,
  type ImportSource,
  type ImportedSession,
} from '@/lib/session-import/schema'

export type ExtractionInput =
  | { source: 'text'; text: string }
  | { source: 'image'; images: string[] }
  | { source: 'table'; text: string }

export type ExtractionResult = {
  sessions: ImportedSession[]
  engine: 'local' | 'ai'
}

export type SessionExtractor = (input: ExtractionInput) => Promise<ExtractionResult>

export class ImportQuotaError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImportQuotaError'
  }
}

function finalize(sessions: ImportedSession[], engine: ExtractionResult['engine']) {
  const nonEmpty = sessions.filter((session) => countImportedExercises(session) > 0)
  nonEmpty.forEach(assertImportBounds)
  return { sessions: nonEmpty, engine }
}

/** Gabarit RCoach : déterministe. Null si l'onglet n'est pas au format gabarit. */
export function extractFromTemplateSheet(sheet: SpreadsheetSheet): ExtractionResult | null {
  const header = detectRcoachTemplate(sheet.rows)
  if (!header) return null
  const { sessions } = parseRcoachTemplateRows(sheet.rows, header, sheet.name === 'CSV' ? null : sheet.name)
  return finalize(sessions, 'local')
}

/** Parseur texte local : utile hors ligne et comme premier passage gratuit. */
export function extractFromTextLocally(text: string): ExtractionResult {
  return finalize([parseSessionText(text)], 'local')
}

export function sheetToExtractionText(sheet: SpreadsheetSheet) {
  return rowsToMarkdown(sheet.rows)
}

/** Extracteur IA via la fonction Nhost `session-import` (clé API côté serveur). */
export function createAiExtractor(nhost: NhostClient): SessionExtractor {
  return async (input) => {
    const token = nhost.getUserSession()?.accessToken
    if (!token) throw new Error('Session expirée.')

    const body: Record<string, unknown> = { source: input.source satisfies ImportSource }
    if (input.source === 'image') body.images = input.images
    else body.text = input.text

    let payload: unknown
    try {
      payload = await postNhostFunction<unknown>(token, 'session-import', body)
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      if (/quota/i.test(message)) throw new ImportQuotaError(message)
      throw error
    }

    const parsed = importedSessionListSchema.parse(payload)
    return finalize(parsed.sessions, 'ai')
  }
}
