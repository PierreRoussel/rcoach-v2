import type { ActiveSetDraft } from '@/lib/db/dexie'
import { isWorkingSet } from '@/lib/workout/progressive-overload'

/**
 * Après validation d'une série, reporte sa charge et ses répétitions sur les séries
 * suivantes **vides** du même exercice et du même genre (échauffement ↔ échauffement,
 * travail ↔ travail) : l'athlète n'a plus qu'à valider s'il refait la même chose.
 *
 * Ne remplace jamais une valeur déjà saisie ou prescrite ; une série à %1RM garde sa
 * charge vide (elle est calculée depuis le 1RM estimé).
 */
export function prefillFollowingSets<T extends ActiveSetDraft>(
  sets: readonly T[],
  completedSetIndex: number,
): T[] {
  const source = sets.find((set) => set.setIndex === completedSetIndex)
  if (!source || (source.weightKg == null && source.reps == null)) {
    return [...sets]
  }

  const sourceIsWorking = isWorkingSet(source)

  return sets.map((set) => {
    if (
      set.setIndex <= completedSetIndex ||
      set.completedAt ||
      isWorkingSet(set) !== sourceIsWorking
    ) {
      return set
    }

    const fillWeight =
      set.weightKg == null && source.weightKg != null && set.targetPercent1rm == null
    const fillReps = set.reps == null && source.reps != null
    if (!fillWeight && !fillReps) {
      return set
    }

    return {
      ...set,
      ...(fillWeight ? { weightKg: source.weightKg } : null),
      ...(fillReps ? { reps: source.reps } : null),
    }
  })
}
