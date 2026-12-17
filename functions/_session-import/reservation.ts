/**
 * P1-06 — réservation atomique du quota d'import IA.
 * La fonction SQL reserve_session_import insère une ligne « pending » sous verrou
 * (comptage + insertion indivisibles), puis la ligne est finalisée avec le statut réel.
 * Une réservation non finalisée (crash) ne compte plus après 15 minutes.
 */
import {
  aiImportQuotaExceededMessage,
  aiImportQuotaWindow,
  buildAiImportQuota,
  SessionImportError,
  type AiImportQuota,
} from './request.ts'

export type ImportReservationDeps = {
  readIsPremium: (userId: string) => Promise<boolean>
  /** Renvoie l'id réservé, ou null si le quota est atteint (atomique côté SQL). */
  reserve: (userId: string, source: string, since: string | null, limit: number) => Promise<string | null>
  /** Nombre d'imports réussis ou réservés dans la fenêtre (pour l'affichage). */
  countUsed: (userId: string, since: string | null) => Promise<number>
  now?: () => Date
}

export type ImportReservation = { id: string; quota: AiImportQuota }

export async function reserveSessionImport(
  deps: ImportReservationDeps,
  userId: string,
  source: string,
): Promise<ImportReservation> {
  const isPremium = await deps.readIsPremium(userId)
  const now = deps.now?.() ?? new Date()
  const window = aiImportQuotaWindow(isPremium, now)
  const id = await deps.reserve(userId, source, window.since, window.limit)
  const used = await deps.countUsed(userId, window.since)
  if (!id) {
    const quota = buildAiImportQuota(isPremium, Math.max(used, window.limit), now)
    throw new SessionImportError(429, aiImportQuotaExceededMessage(quota), quota)
  }
  // `used` inclut la réservation courante : le quota renvoyé est celui avant l'import.
  return { id, quota: buildAiImportQuota(isPremium, Math.max(0, used - 1), now) }
}
