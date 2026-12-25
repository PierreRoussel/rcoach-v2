import type { NhostClient } from '@nhost/nhost-js'

import { NhostFunctionError, postNhostFunction } from '@/lib/nhost/function-request'
import { AI_MEAL_UNAVAILABLE_MESSAGE } from '@/lib/nutrition/ai-entry/analyze-meal-text'
import {
  MEAL_PHOTO_ERROR_CODES,
  mealPhotoQuotaSchema,
  mealPhotoResponseSchema,
  PREMIUM_MONTHLY_MEAL_PHOTOS,
  type MealPhotoErrorCode,
  type MealPhotoQuota,
  type MealPhotoResponse,
} from '@/lib/nutrition/ai-entry/contract'
import type { MealType } from '@/lib/nutrition/types'

const FUNCTION_NAME = 'analyze-meal-photo'

export type MealPhotoErrorKind = MealPhotoErrorCode | 'offline'

export const MEAL_PHOTO_OFFLINE_MESSAGE = 'Hors ligne : l’analyse photo a besoin d’une connexion.'
export const MEAL_PHOTO_EMPTY_MESSAGE = 'Je n’ai reconnu aucun aliment. Cette photo n’est pas décomptée.'

export function mealPhotoQuotaMessage(quota: Pick<MealPhotoQuota, 'isPremium' | 'limit'> | null) {
  if (quota?.isPremium) {
    return `Tu as utilisé tes ${quota.limit} photos du mois. Elles se renouvellent le 1er.`
  }
  const offered = quota ? `Tes ${quota.limit} photos offertes sont utilisées.` : 'Tes photos offertes sont utilisées.'
  return `${offered} Passe Premium pour ${PREMIUM_MONTHLY_MEAL_PHOTOS} photos par mois, ou décris ton repas.`
}

export function mealPhotoRemainingLabel(quota: MealPhotoQuota) {
  const plural = quota.remaining > 1 ? 's' : ''
  return quota.period === 'month'
    ? `${quota.remaining} photo${plural} restante${plural} ce mois-ci`
    : `${quota.remaining} photo${plural} offerte${plural} restante${plural}`
}

function messageForKind(kind: MealPhotoErrorKind, quota: MealPhotoQuota | null) {
  switch (kind) {
    case 'offline':
      return MEAL_PHOTO_OFFLINE_MESSAGE
    case 'photo_quota':
      return mealPhotoQuotaMessage(quota)
    case 'photo_attempts':
      return 'Trop d’essais ce mois-ci. Décris ton repas ou ajoute tes aliments manuellement.'
    case 'photo_budget':
      return 'L’analyse photo est en pause ce mois-ci. Décris ton repas à la place.'
    case 'rate_limited':
      return 'Trop de demandes, réessaie dans une minute.'
    default:
      return AI_MEAL_UNAVAILABLE_MESSAGE
  }
}

export class MealPhotoError extends Error {
  readonly kind: MealPhotoErrorKind
  readonly quota: MealPhotoQuota | null

  constructor(kind: MealPhotoErrorKind, quota: MealPhotoQuota | null = null) {
    super(messageForKind(kind, quota))
    this.name = 'MealPhotoError'
    this.kind = kind
    this.quota = quota
  }
}

/** Erreur HTTP → message ; tout code inconnu (fonction absente, 404…) devient « indisponible ». */
export function toMealPhotoError(error: unknown): MealPhotoError {
  if (error instanceof MealPhotoError) return error
  if (!(error instanceof NhostFunctionError)) return new MealPhotoError('unavailable')
  const payload = (error.payload ?? {}) as { code?: unknown; quota?: unknown }
  const code = MEAL_PHOTO_ERROR_CODES.find((value) => value === payload.code)
  const quota = mealPhotoQuotaSchema.safeParse(payload.quota)
  return new MealPhotoError(code ?? 'unavailable', quota.success ? quota.data : null)
}

function readToken(nhost: NhostClient) {
  const token = nhost.getUserSession()?.accessToken
  if (!token) throw new MealPhotoError('unavailable')
  return token
}

export async function fetchMealPhotoQuota(nhost: NhostClient): Promise<MealPhotoQuota> {
  try {
    const payload = await postNhostFunction<{ quota?: unknown }>(readToken(nhost), FUNCTION_NAME, { action: 'quota' })
    return mealPhotoQuotaSchema.parse(payload?.quota)
  } catch (error) {
    throw toMealPhotoError(error)
  }
}

export async function analyzeMealPhoto(
  nhost: NhostClient,
  input: { image: string; note: string; mealType: MealType },
  options: { isOnline: boolean },
): Promise<MealPhotoResponse> {
  if (!options.isOnline) throw new MealPhotoError('offline')
  try {
    const payload = await postNhostFunction<unknown>(readToken(nhost), FUNCTION_NAME, {
      image: input.image,
      note: input.note.trim() || undefined,
      mealType: input.mealType,
    })
    return mealPhotoResponseSchema.parse(payload)
  } catch (error) {
    throw toMealPhotoError(error)
  }
}
