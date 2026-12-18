/** Valeur brute d'une cellule avant sérialisation. */
export type CsvCell = string | number | boolean | null | undefined

export type CsvColumn<Row> = {
  /** En-tête de colonne (première ligne du fichier). */
  header: string
  value: (row: Row) => CsvCell
}

export type CsvOptions = {
  /** `;` pour un tableur français, `,` pour les formats d'échange (Hevy / Strong). */
  separator?: ',' | ';' | '\t'
  /** Virgule décimale (tableur français). À combiner avec le séparateur `;`. */
  decimalComma?: boolean
  /** BOM UTF-8 : Excel lit alors correctement les accents. */
  bom?: boolean
}

const UTF8_BOM = '\uFEFF'

/**
 * Injection de formule (CWE-1236) : un texte commençant par `=`, `+`, `@` ou `-`
 * serait interprété par le tableur. On le préfixe d'une apostrophe. Seul un nombre
 * négatif entier ou décimal (`-12`, `-0,5`) reste intact : `-1+1` est une formule
 * (revue F10).
 */
const FORMULA_PREFIX = /^[=+@\t\r-]/
const NEGATIVE_NUMBER = /^-\d+(?:[.,]\d+)?$/

export function neutralizeFormula(text: string): string {
  return FORMULA_PREFIX.test(text) && !NEGATIVE_NUMBER.test(text) ? `'${text}` : text
}

function formatCell(value: CsvCell, decimalComma: boolean): string {
  if (value == null) {
    return ''
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return ''
    }
    const text = String(value)
    return decimalComma ? text.replace('.', ',') : text
  }
  if (typeof value === 'boolean') {
    return value ? 'oui' : 'non'
  }
  return neutralizeFormula(value)
}

/** Échappement RFC 4180 : guillemets doublés, champ entouré si nécessaire. */
export function escapeCsvField(text: string, separator: string): string {
  const needsQuotes =
    text.includes(separator) ||
    text.includes('"') ||
    text.includes('\n') ||
    text.includes('\r') ||
    text !== text.trim()
  if (!needsQuotes) {
    return text
  }
  return `"${text.replaceAll('"', '""')}"`
}

/** Sérialise des lignes en CSV (fin de ligne CRLF, comme Excel et la RFC 4180). */
export function toCsv<Row>(
  rows: readonly Row[],
  columns: readonly CsvColumn<Row>[],
  options: CsvOptions = {},
): string {
  const separator = options.separator ?? ','
  const decimalComma = options.decimalComma ?? false
  const lines = [
    columns.map((column) => escapeCsvField(column.header, separator)).join(separator),
    ...rows.map((row) =>
      columns
        .map((column) =>
          escapeCsvField(formatCell(column.value(row), decimalComma), separator),
        )
        .join(separator),
    ),
  ]
  const body = `${lines.join('\r\n')}\r\n`
  return options.bom ? `${UTF8_BOM}${body}` : body
}
