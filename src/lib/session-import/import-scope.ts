/** Contexte par défaut : import depuis l'app athlète (`/app/sessions/import`). */
export const DEFAULT_IMPORT_SCOPE = 'app'

/** Contexte d'un import lancé depuis un jour de programme coach. */
export function programDayImportScope(programId: string, dayIso: string) {
  return `program:${programId}:${dayIso}`
}

/**
 * Un brouillon local ne reprend que dans le contexte qui l'a créé : un import
 * commencé dans l'app ne doit pas atterrir dans un programme coach (et inversement).
 * Les brouillons antérieurs, sans `scope`, appartiennent à l'app.
 */
export function isImportDraftForScope(payload: unknown, scope: string) {
  const draftScope =
    payload &&
    typeof payload === 'object' &&
    typeof (payload as { scope?: unknown }).scope === 'string'
      ? (payload as { scope: string }).scope
      : DEFAULT_IMPORT_SCOPE
  return draftScope === scope
}
