/**
 * Copie locale des correspondances choisies à l'import (nom lu → exercice).
 * Sert hors ligne et quand la table `exercise_import_aliases` est indisponible ;
 * la copie serveur reste la référence partagée entre appareils.
 * Clé par compte, purgée à la déconnexion (`USER_SCOPED_LOCAL_STORAGE_PREFIXES`).
 */
import type { ImportAlias } from '@/lib/session-import/resolve-exercises'

export const LOCAL_IMPORT_ALIASES_PREFIX = 'rcoach:import-aliases:'

/** Au-delà, les plus anciennes sont oubliées. */
export const LOCAL_IMPORT_ALIASES_MAX = 500

type AliasStore = Pick<Storage, 'getItem' | 'setItem'>

function defaultStore(): AliasStore | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function isAlias(value: unknown): value is ImportAlias {
  if (!value || typeof value !== 'object') return false
  const alias = value as Record<string, unknown>
  return (
    typeof alias.alias_normalized === 'string' &&
    alias.alias_normalized.length > 0 &&
    typeof alias.exercise_id === 'string' &&
    alias.exercise_id.length > 0 &&
    (alias.equipment === null || typeof alias.equipment === 'string')
  )
}

export function readLocalImportAliases(
  userId: string | null | undefined,
  store: AliasStore | null = defaultStore(),
): ImportAlias[] {
  if (!userId || !store) return []
  try {
    const parsed: unknown = JSON.parse(store.getItem(`${LOCAL_IMPORT_ALIASES_PREFIX}${userId}`) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isAlias) : []
  } catch {
    return []
  }
}

/** Ajoute ou remplace des alias (le dernier choix gagne). */
export function saveLocalImportAliases(
  userId: string | null | undefined,
  aliases: ImportAlias[],
  store: AliasStore | null = defaultStore(),
): void {
  if (!userId || !store || aliases.length === 0) return
  const merged = mergeImportAliases(readLocalImportAliases(userId, store), aliases)
  try {
    store.setItem(
      `${LOCAL_IMPORT_ALIASES_PREFIX}${userId}`,
      JSON.stringify(merged.slice(-LOCAL_IMPORT_ALIASES_MAX)),
    )
  } catch {
    // Stockage plein ou indisponible : la copie serveur suffit.
  }
}

/** Fusion par nom lu : `override` gagne, l'ordre d'insertion suit le dernier choix. */
export function mergeImportAliases(base: ImportAlias[], override: ImportAlias[]): ImportAlias[] {
  const byAlias = new Map<string, ImportAlias>()
  for (const alias of base) byAlias.set(alias.alias_normalized, alias)
  for (const alias of override) {
    byAlias.delete(alias.alias_normalized)
    byAlias.set(alias.alias_normalized, alias)
  }
  return [...byAlias.values()]
}
