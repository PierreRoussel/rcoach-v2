export const SESSION_IMPORT_MAX_BODY_BYTES = 6 * 1024 * 1024
export const SESSION_IMPORT_MAX_IMAGES = 4
export const SESSION_IMPORT_MAX_TEXT = 16000
export const FREE_MONTHLY_IMPORTS = 3
export const PREMIUM_MONTHLY_IMPORTS = 100

export type SessionImportRequest =
  | { source: 'text' | 'table'; text: string }
  | { source: 'image'; images: string[] }

export class SessionImportError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
    this.name = 'SessionImportError'
  }
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

/** Validation de l'entrée (taille, nombre d'images, JPEG base64). */
export function parseSessionImportRequest(body: unknown): SessionImportRequest {
  const raw = typeof body === 'string' ? body : JSON.stringify(body ?? null)
  if (raw.length > SESSION_IMPORT_MAX_BODY_BYTES) {
    throw new SessionImportError(413, 'Requête trop volumineuse (6 Mo max).')
  }

  const payload = (typeof body === 'string' ? safeJson(body) : body) as Record<string, unknown> | null
  if (!payload || typeof payload !== 'object') {
    throw new SessionImportError(400, 'Corps de requête invalide.')
  }

  if (payload.source === 'text' || payload.source === 'table') {
    const text = typeof payload.text === 'string' ? payload.text.trim() : ''
    if (!text) throw new SessionImportError(400, 'Texte vide.')
    if (text.length > SESSION_IMPORT_MAX_TEXT) {
      throw new SessionImportError(413, 'Texte trop long.')
    }
    return { source: payload.source, text }
  }

  if (payload.source === 'image') {
    const images = Array.isArray(payload.images) ? payload.images : []
    if (images.length < 1 || images.length > SESSION_IMPORT_MAX_IMAGES) {
      throw new SessionImportError(400, `1 à ${SESSION_IMPORT_MAX_IMAGES} images.`)
    }
    if (!images.every((image) => typeof image === 'string' && BASE64.test(image.slice(0, 2000)))) {
      throw new SessionImportError(400, 'Image invalide.')
    }
    return { source: 'image', images: images as string[] }
  }

  throw new SessionImportError(400, 'Source inconnue.')
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

export function monthlyImportLimit(isPremium: boolean) {
  return isPremium ? PREMIUM_MONTHLY_IMPORTS : FREE_MONTHLY_IMPORTS
}

export function startOfUtcMonth(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
}

/** Sonnet pour la photo et le texte libre, Haiku pour les tableaux déjà structurés. */
export function modelForSource(source: SessionImportRequest['source']) {
  return source === 'table' ? 'claude-haiku-5-5' : 'claude-sonnet-5-5'
}
