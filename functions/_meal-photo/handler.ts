/**
 * Logique de la fonction `analyze-meal-photo`, dépendances injectées pour les tests.
 * La réservation (quota, essais, plafond global) précède toujours l'appel payant.
 * Ni la photo, ni la note, ni la réponse ne sont stockées ou journalisées.
 */
import {
  FREE_LIFETIME_MEAL_PHOTOS,
  FREE_MONTHLY_PHOTO_ATTEMPTS,
  PREMIUM_MONTHLY_MEAL_PHOTOS,
  PREMIUM_MONTHLY_PHOTO_ATTEMPTS,
  type MealPhotoErrorCode,
  type MealPhotoQuota,
} from '../../src/lib/nutrition/ai-entry/contract.ts'
import { isFailedStopReason, parseMealAnalysis } from '../_meal-analysis/output.ts'
import { startOfNextUtcMonth, startOfUtcMonth } from '../_session-import/request.ts'
import { usageCostMicroUsd, type TokenUsage } from './cost.ts'
import {
  isPhotoQuotaRequest,
  MealPhotoRequestError,
  parseMealPhotoRequest,
  type MealPhotoRequest,
} from './request.ts'

export type PhotoUsage = {
  /** Photos réussies (ou en cours) dans la fenêtre du quota. */
  used: number
  /** Essais du mois, échecs compris. */
  attempts: number
  /** Dépense de toute l'app ce mois-ci, réservations comprises. */
  spentMicroUsd: number
}

export type PhotoReservation = {
  userId: string
  since: string | null
  limit: number
  attemptLimit: number
  reservedCost: number
  budget: number
}

export type PhotoFinalization = {
  status: 'success' | 'empty' | 'error'
  latencyMs: number
  usage: TokenUsage | null
  /** Absent : le coût réservé est conservé (l'appel a pu être facturé). */
  costMicroUsd?: number
}

export type PhotoModelResult = { raw: string; stopReason: string | null; usage: TokenUsage }

/** Échec de l'appel IA. `billed: false` : l'API a refusé la requête, rien n'a été facturé. */
export class PhotoModelError extends Error {
  readonly statusCode: 502 | 503
  readonly billed: boolean

  constructor(statusCode: 502 | 503, billed: boolean) {
    super('Analyse photo indisponible.')
    this.statusCode = statusCode
    this.billed = billed
    this.name = 'PhotoModelError'
  }
}

export type MealPhotoDeps = {
  model: string
  budgetMicroUsd: number
  /** Coupure manuelle ou clé absente. */
  isEnabled: () => boolean
  readUserId: (headers: Record<string, string | string[] | undefined>) => Promise<string | null>
  /** Limite par minute ; la lecture du quota a son propre compteur. */
  allowCall: (userId: string, kind: 'quota' | 'analyze') => Promise<boolean>
  readIsPremium: (userId: string) => Promise<boolean>
  readUsage: (userId: string, since: string | null, monthStart: string) => Promise<PhotoUsage>
  maxCost: (input: MealPhotoRequest) => number
  /** Réservation atomique : id, ou null si une barrière bloque. */
  reserve: (reservation: PhotoReservation) => Promise<string | null>
  finalize: (id: string, result: PhotoFinalization) => Promise<void>
  analyze: (input: MealPhotoRequest) => Promise<PhotoModelResult>
  now?: () => Date
}

export type MealPhotoResult = { status: number; body: Record<string, unknown> }

const ERROR_TEXT: Record<MealPhotoErrorCode, string> = {
  invalid: 'Requête invalide.',
  photo_quota: 'Quota de photos atteint.',
  rate_limited: 'Trop de demandes, réessaie dans une minute.',
  photo_attempts: "Trop d'essais ce mois-ci.",
  photo_budget: "L'analyse photo est en pause ce mois-ci.",
  photo_disabled: "L'analyse photo est désactivée.",
  unavailable: 'Analyse indisponible, ajoute tes aliments manuellement.',
}

function failure(status: number, code: MealPhotoErrorCode, extra: Record<string, unknown> = {}): MealPhotoResult {
  return { status, body: { error: ERROR_TEXT[code], code, ...extra } }
}

export function mealPhotoPlan(isPremium: boolean, now: Date) {
  return isPremium
    ? {
        isPremium,
        period: 'month' as const,
        limit: PREMIUM_MONTHLY_MEAL_PHOTOS,
        attemptLimit: PREMIUM_MONTHLY_PHOTO_ATTEMPTS,
        since: startOfUtcMonth(now),
        resetsAt: startOfNextUtcMonth(now),
      }
    : {
        isPremium,
        period: 'lifetime' as const,
        limit: FREE_LIFETIME_MEAL_PHOTOS,
        attemptLimit: FREE_MONTHLY_PHOTO_ATTEMPTS,
        since: null,
        resetsAt: null,
      }
}

function buildQuota(plan: ReturnType<typeof mealPhotoPlan>, used: number): MealPhotoQuota {
  return {
    isPremium: plan.isPremium,
    period: plan.period,
    limit: plan.limit,
    used,
    remaining: Math.max(0, plan.limit - used),
    resetsAt: plan.resetsAt,
  }
}

export async function handleMealPhoto(
  deps: MealPhotoDeps,
  req: { headers: Record<string, string | string[] | undefined>; body?: unknown },
): Promise<MealPhotoResult> {
  const userId = await deps.readUserId(req.headers).catch(() => null)
  if (!userId) return { status: 401, body: { error: 'Non authentifié.' } }

  const now = deps.now?.() ?? new Date()
  const quotaOnly = isPhotoQuotaRequest(req.body)
  if (!(await deps.allowCall(userId, quotaOnly ? 'quota' : 'analyze'))) return failure(429, 'rate_limited')

  if (quotaOnly) {
    if (!deps.isEnabled()) return failure(503, 'photo_disabled')
    try {
      const plan = mealPhotoPlan(await deps.readIsPremium(userId), now)
      const usage = await deps.readUsage(userId, plan.since, startOfUtcMonth(now))
      return { status: 200, body: { quota: buildQuota(plan, usage.used) } }
    } catch {
      return failure(503, 'unavailable')
    }
  }

  let input: MealPhotoRequest
  try {
    input = parseMealPhotoRequest(req.body)
  } catch (error) {
    if (!(error instanceof MealPhotoRequestError)) return failure(400, 'invalid')
    return failure(error.statusCode, 'invalid', { error: error.message })
  }

  if (!deps.isEnabled()) return failure(503, 'photo_disabled')

  let reservationId: string
  let plan: ReturnType<typeof mealPhotoPlan>
  let usedAfter: number
  try {
    plan = mealPhotoPlan(await deps.readIsPremium(userId), now)
    const reservedCost = deps.maxCost(input)
    const id = await deps.reserve({
      userId,
      since: plan.since,
      limit: plan.limit,
      attemptLimit: plan.attemptLimit,
      reservedCost,
      budget: deps.budgetMicroUsd,
    })
    if (!id) {
      const usage = await deps.readUsage(userId, plan.since, startOfUtcMonth(now))
      const quota = buildQuota(plan, usage.used)
      if (usage.used >= plan.limit) return failure(429, 'photo_quota', { quota })
      if (usage.attempts >= plan.attemptLimit) return failure(429, 'photo_attempts', { quota })
      return failure(503, 'photo_budget', { quota })
    }
    reservationId = id
    // Compteur affiché seulement : une erreur de lecture ne doit pas perdre la réservation.
    usedAfter = await deps
      .readUsage(userId, plan.since, startOfUtcMonth(now))
      .then((usage) => usage.used)
      .catch(() => 1)
  } catch {
    // Base indisponible : jamais d'appel payant sans réservation.
    return failure(503, 'unavailable')
  }

  const startedAt = Date.now()
  const finalize = (result: Omit<PhotoFinalization, 'latencyMs'>) =>
    deps
      .finalize(reservationId, { ...result, latencyMs: Date.now() - startedAt })
      .catch(() => console.error('[analyze-meal-photo] finalisation impossible'))

  let result: PhotoModelResult
  try {
    result = await deps.analyze(input)
  } catch (error) {
    const known = error instanceof PhotoModelError ? error : null
    await finalize({
      status: 'error',
      usage: null,
      ...(known && !known.billed ? { costMicroUsd: 0 } : {}),
    })
    return failure(known?.statusCode ?? 502, 'unavailable')
  }

  const billing = { usage: result.usage, costMicroUsd: usageCostMicroUsd(deps.model, result.usage) }
  const analysis = isFailedStopReason(result.stopReason)
    ? null
    : parseMealAnalysis(result.raw, { photo: true, hasText: input.note.length > 0 })
  if (!analysis) {
    await finalize({ status: 'error', ...billing })
    return failure(502, 'unavailable')
  }

  const empty = analysis.items.length === 0
  await finalize({ status: empty ? 'empty' : 'success', ...billing })
  // `usedAfter` inclut la réservation : une photo sans aliment n'est pas décomptée.
  const used = Math.max(0, empty ? usedAfter - 1 : usedAfter)
  return { status: 200, body: { items: analysis.items, quota: buildQuota(plan, used) } }
}
