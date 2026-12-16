export const SESSION_IMPORT_MAX_BODY_BYTES = 6 * 1024 * 1024
export const SESSION_IMPORT_MAX_IMAGES = 4
export const SESSION_IMPORT_MAX_TEXT = 16000
/**
 * Quotas d'imports IA (appels Claude réels uniquement : le gabarit Excel et le
 * parseur texte local ne sont jamais décomptés). Modifier ici pour ajuster.
 * - Gratuit : 1 import IA à vie (découverte).
 * - Premium : 30 imports IA par mois calendaire UTC (≈ 1/jour, coût Haiku négligeable).
 */
export const FREE_LIFETIME_AI_IMPORTS = 1
export const PREMIUM_MONTHLY_AI_IMPORTS = 30

export type AiImportQuotaPeriod = 'lifetime' | 'month'

export type AiImportQuota = {
  isPremium: boolean
  period: AiImportQuotaPeriod
  limit: number
  used: number
  remaining: number
  /** Début de la fenêtre de décompte (null = à vie). */
  since: string | null
  /** Prochaine remise à zéro (null = jamais, compte gratuit). */
  resetsAt: string | null
}

export type SessionImportRequest =
  | { source: 'text' | 'table'; text: string }
  | { source: 'image'; images: string[] }

export class SessionImportError extends Error {
  readonly statusCode: number
  readonly quota: AiImportQuota | null

  constructor(statusCode: number, message: string, quota: AiImportQuota | null = null) {
    super(message)
    this.statusCode = statusCode
    this.quota = quota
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

export function startOfUtcMonth(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
}

export function startOfNextUtcMonth(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString()
}

/** Fenêtre de décompte selon l'abonnement : à vie en gratuit, mois UTC en Premium. */
export function aiImportQuotaWindow(isPremium: boolean, now = new Date()) {
  return isPremium
    ? { period: 'month' as const, limit: PREMIUM_MONTHLY_AI_IMPORTS, since: startOfUtcMonth(now), resetsAt: startOfNextUtcMonth(now) }
    : { period: 'lifetime' as const, limit: FREE_LIFETIME_AI_IMPORTS, since: null, resetsAt: null }
}

export function buildAiImportQuota(isPremium: boolean, used: number, now = new Date()): AiImportQuota {
  const window = aiImportQuotaWindow(isPremium, now)
  return { isPremium, ...window, used, remaining: Math.max(0, window.limit - used) }
}

export function aiImportQuotaExceededMessage(quota: AiImportQuota) {
  return quota.isPremium
    ? `Quota d'import IA atteint (${quota.limit} par mois). Il se renouvelle le 1er du mois.`
    : `Quota d'import IA gratuit atteint (${quota.limit} import offert). Passez Premium pour ${PREMIUM_MONTHLY_AI_IMPORTS} imports IA par mois.`
}

/** `{ "action": "quota" }` : lecture du quota restant, sans appel IA. */
export function isQuotaRequest(body: unknown) {
  const payload = typeof body === 'string' ? safeJson(body) : body
  return Boolean(payload && typeof payload === 'object' && (payload as { action?: unknown }).action === 'quota')
}

/** Haiku 5.5 pour toutes les sources (photo, texte, tableau) : lit les images, coût minimal. */
export function modelForSource() {
  return 'claude-haiku-5-5'
}
