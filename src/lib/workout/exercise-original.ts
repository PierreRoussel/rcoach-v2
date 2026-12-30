import type { Exercise } from '@/lib/graphql/operations'

type Named = { exerciseId?: string | null; exerciseName: string }
type CatalogRow = Pick<Exercise, 'id' | 'name'> & Partial<Pick<Exercise, 'name_fr' | 'equipment' | 'is_public' | 'forked_from_id'>>

const key = (name: string | null | undefined) => (name ?? '').trim().toLowerCase()

/**
 * Exercice du catalogue dont une fiche perso est tirée : l'original d'une copie,
 * sinon l'exercice public du même nom (français ou anglais). Les dessins sont
 * rattachés au nom anglais, qu'une copie renommée a perdu.
 */
export function findCatalogOriginal<T extends CatalogRow>(exercise: Named, catalog: readonly T[] | undefined): T | null {
  if (!catalog) return null
  const own = catalog.find((row) => row.id === exercise.exerciseId)
  const original = own?.forked_from_id ? catalog.find((row) => row.id === own.forked_from_id) : undefined
  if (original) return original
  const names = new Set([exercise.exerciseName, own?.name, own?.name_fr].map(key).filter(Boolean))
  return catalog.find((row) => row.is_public && (names.has(key(row.name_fr)) || names.has(key(row.name)))) ?? null
}
