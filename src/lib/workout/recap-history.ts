/** Récap Bento rouvert depuis l'historique : deep-link `?recap=1` et état de chargement. */

export type StoredRecapStatus = 'loading' | 'error' | 'ready'

/** Accepte `?recap=1`, `?recap=true` (TanStack peut parser en nombre ou booléen). */
export function parseRecapSearchFlag(value: unknown): boolean {
  return value === 1 || value === true || value === '1' || value === 'true'
}

/**
 * Historique complet requis pour détecter les records et comparer aux 4 semaines.
 * Les extras (horodatages, FC) sont tolérants : absents → replis du modèle.
 */
export function resolveStoredRecapStatus(input: {
  historyLoading: boolean
  historyError: unknown
}): StoredRecapStatus {
  if (input.historyError) {
    return 'error'
  }
  return input.historyLoading ? 'loading' : 'ready'
}

export function storedRecapErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? `Impossible de charger le récap : ${error.message}`
    : 'Impossible de charger le récap de cette séance.'
}
