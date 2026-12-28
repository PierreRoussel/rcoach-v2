/**
 * Erreurs non gérées de l'app : format et nettoyage, partagés entre l'app (avant l'envoi)
 * et la fonction `client-error` (avant l'enregistrement). Aucun import, pour les deux.
 */
export const CLIENT_ERROR_PLATFORMS = ['android', 'web'] as const
export const CLIENT_ERROR_SOURCES = ['window', 'promise', 'route'] as const
export const CLIENT_ERROR_RETENTION_DAYS = 30

export type ClientErrorPlatform = (typeof CLIENT_ERROR_PLATFORMS)[number]
export type ClientErrorSource = (typeof CLIENT_ERROR_SOURCES)[number]

export type ClientErrorReport = {
  platform: ClientErrorPlatform
  source: ClientErrorSource
  message: string
  stack: string
  route: string
  version: string
}

const MAX_MESSAGE = 300
const MAX_STACK = 1500
const MAX_FRAMES = 12
const MAX_ROUTE = 120
/** Borne l'entrée avant les expressions régulières. */
const MAX_RAW = 6000

/**
 * Garde la forme technique du message, retire tout ce qui peut venir d'une personne :
 * adresses, jetons, identifiants, textes cités et nombres (poids, charges, calories).
 */
export function sanitizeErrorMessage(raw: string): string {
  return raw
    .slice(0, MAX_RAW)
    .replace(/[\r\n\t]+/g, ' ')
    // Seuls noms cités gardés : ceux du code (« reading 'exercises' »).
    .replace(/\b(reading|setting) '([A-Za-z_$][\w$]{0,40})'/g, '$1 <$2>')
    .replace(/"[^"]*("|$)/g, '<texte>')
    .replace(/`[^`]*(`|$)/g, '<texte>')
    .replace(/«[^»]*(»|$)/g, '<texte>')
    .replace(/“[^”]*(”|$)/g, '<texte>')
    .replace(/(^|[\s(:=[,])'.*'/g, '$1<texte>')
    .replace(/\b[a-z][a-z0-9+.-]{1,20}:\/\/\S+/gi, '<url>')
    .replace(/[^\s@<>]{1,64}@[^\s@<>,;:()]{1,255}/g, '<email>')
    .replace(/\?[^\s=]{1,80}=\S*/g, '')
    .replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, '<id>')
    .replace(/\b(bearer\s+|(?:token|jeton)\s*[:=]\s*)\S+/gi, '$1<jeton>')
    .replace(/[\w.~+/-]{24,}=*/g, (word) => (/\d/.test(word) ? '<jeton>' : word))
    // Codes utiles (« React error #418 », « HTTP 500 ») gardés, autres nombres masqués.
    .replace(/(#|\b(?:HTTP|status|status code) )?\d+(?:[.,]\d+)*/gi, (match, prefix?: string) =>
      prefix ? match : 'N',
    )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_MESSAGE)
}

/** Une ligne « fonction fichier:ligne:colonne » par appel ; tout le reste est jeté. */
export function sanitizeErrorStack(raw: string): string {
  const frames: string[] = []
  for (const line of raw.slice(0, MAX_RAW).split('\n')) {
    const place = /([\w.$-]{1,80}\.(?:js|mjs|ts|tsx|jsx))(?:\?[^\s:)]*)?:(\d{1,7})(?::(\d{1,7}))?\)?\s*$/.exec(line)
    if (!place) continue
    const name = /^\s*(?:at )?(?:async )?([\w.$]{1,60})(?: \(|@| [\w.$-]+:\d)/.exec(line)?.[1] ?? '?'
    frames.push(`${name} ${place[1]}:${place[2]}${place[3] ? `:${place[3]}` : ''}`)
    if (frames.length === MAX_FRAMES) break
  }
  return frames.join('\n').slice(0, MAX_STACK)
}

/** Modèle de route ; un segment qui ressemble à une valeur devient `:id`. */
export function normalizeErrorRoute(raw: string): string {
  const path = raw.slice(0, 500).split(/[?#]/)[0]
  if (!path.startsWith('/')) return ''
  return path
    .split('/')
    .map((segment) =>
      segment === '' || /^\$?[A-Za-z_-]{0,40}$/.test(segment) ? segment : ':id',
    )
    .join('/')
    .slice(0, MAX_ROUTE)
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** Lit et nettoie un signalement ; `null` s'il est inexploitable. */
export function parseClientErrorReport(body: unknown): ClientErrorReport | null {
  let payload = body
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload)
    } catch {
      return null
    }
  }
  if (!payload || typeof payload !== 'object') return null
  const raw = payload as Record<string, unknown>
  const platform = CLIENT_ERROR_PLATFORMS.find((value) => value === raw.platform)
  const source = CLIENT_ERROR_SOURCES.find((value) => value === raw.source)
  const message = sanitizeErrorMessage(text(raw.message))
  if (!platform || !source || !message) return null
  const version = text(raw.version)
  return {
    platform,
    source,
    message,
    stack: sanitizeErrorStack(text(raw.stack)),
    route: normalizeErrorRoute(text(raw.route)),
    version: /^[\w.-]{1,32}$/.test(version) ? version : '',
  }
}

/**
 * Ce qui identifie une erreur d'une version à l'autre : plateforme et message nettoyé. La pile
 * et la route n'y entrent pas : noms de fichiers et lignes changent à chaque build.
 */
export function clientErrorGroupingKey(report: ClientErrorReport): string {
  return `${report.platform}|${report.message}`
}
