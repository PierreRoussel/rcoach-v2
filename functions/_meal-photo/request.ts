import {
  AI_MEAL_PHOTO_MAX_BASE64_LENGTH,
  AI_MEAL_PHOTO_NOTE_MAX_LENGTH,
} from '../../src/lib/nutrition/ai-entry/contract.ts'
import { MEAL_TYPES, type MealType } from '../_meal-text/handler.ts'

export type MealPhotoRequest = {
  image: string
  width: number
  height: number
  note: string
  mealType: MealType | null
}

export class MealPhotoRequestError extends Error {
  readonly statusCode: 400 | 413

  constructor(statusCode: 400 | 413, message: string) {
    super(message)
    this.statusCode = statusCode
    this.name = 'MealPhotoRequestError'
  }
}

/** Au-delà, l'image coûterait plus que prévu : l'app envoie 1 024 px au maximum. */
export const MEAL_PHOTO_SERVER_MAX_SIDE = 1600

function readPayload(body: unknown): Record<string, unknown> | null {
  let payload = body
  if (typeof body === 'string') {
    try {
      payload = JSON.parse(body)
    } catch {
      return null
    }
  }
  return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null
}

/** `{ "action": "quota" }` : lecture du quota restant, sans appel IA. */
export function isPhotoQuotaRequest(body: unknown) {
  return readPayload(body)?.action === 'quota'
}

/** Dimensions lues dans l'en-tête JPEG (segment SOF). Null si ce n'est pas un JPEG lisible. */
export function readJpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null
  let offset = 2
  while (offset + 9 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null
    const marker = bytes[offset + 1]!
    if (marker === 0xff) {
      offset += 1
      continue
    }
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
    if (isFrame) {
      const height = (bytes[offset + 5]! << 8) | bytes[offset + 6]!
      const width = (bytes[offset + 7]! << 8) | bytes[offset + 8]!
      return width > 0 && height > 0 ? { width, height } : null
    }
    offset += 2 + ((bytes[offset + 2]! << 8) | bytes[offset + 3]!)
  }
  return null
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

export function parseMealPhotoRequest(body: unknown): MealPhotoRequest {
  const payload = readPayload(body)
  if (!payload) throw new MealPhotoRequestError(400, 'Corps de requête invalide.')

  const image = typeof payload.image === 'string' ? payload.image : ''
  if (!image) throw new MealPhotoRequestError(400, 'Photo manquante.')
  if (image.length > AI_MEAL_PHOTO_MAX_BASE64_LENGTH) {
    throw new MealPhotoRequestError(413, 'Photo trop lourde (1,5 Mo max).')
  }
  const size = BASE64.test(image) ? readJpegSize(Buffer.from(image, 'base64')) : null
  if (!size) throw new MealPhotoRequestError(400, 'Photo illisible (JPEG attendu).')
  if (Math.max(size.width, size.height) > MEAL_PHOTO_SERVER_MAX_SIDE) {
    throw new MealPhotoRequestError(413, `Photo trop grande (${MEAL_PHOTO_SERVER_MAX_SIDE} px max).`)
  }

  const note = typeof payload.note === 'string' ? payload.note.trim() : ''
  if (note.length > AI_MEAL_PHOTO_NOTE_MAX_LENGTH) {
    throw new MealPhotoRequestError(400, `Précision trop longue (${AI_MEAL_PHOTO_NOTE_MAX_LENGTH} caractères max).`)
  }

  const mealType = MEAL_TYPES.find((value) => value === payload.mealType) ?? null
  return { image, ...size, note, mealType }
}
