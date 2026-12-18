/**
 * Revue des exercices d'un historique CSV (Hevy / Strong) avant import :
 * chaque nom distinct est rapproché du catalogue, puis confirmé, corrigé
 * ou ignoré explicitement par l'utilisateur. Rien n'est ignoré en silence.
 */
import type { Exercise } from '@/lib/graphql/operations'
import type { HistoryExerciseChoice, HistoryExerciseSummary } from '@/lib/hevy/import'
import {
  resolveImportedExercise,
  type ExerciseResolution,
  type ImportAlias,
} from '@/lib/session-import/resolve-exercises'
import { preselect, type ReviewDecision } from '@/lib/session-import/to-template-draft'

export type HistoryReviewItem = {
  key: string
  imported: { raw_name: string }
  resolution: ExerciseResolution
  decision: ReviewDecision | null
  /** Choix fait ou validé par l'utilisateur (plus « à vérifier »). */
  confirmed: boolean
  workoutCount: number
  setCount: number
}

export type HistoryReviewStatus = 'ok' | 'check' | 'unknown' | 'ignored'

export function buildHistoryReviewItems(
  exercises: HistoryExerciseSummary[],
  catalog: Exercise[],
  aliases: ImportAlias[] = [],
): HistoryReviewItem[] {
  return exercises.map((exercise) => {
    const resolution = resolveImportedExercise(
      { raw_name: exercise.name, normalized_name_en: '', equipment_hint: null },
      catalog,
      aliases,
    )
    return {
      key: exercise.name,
      imported: { raw_name: exercise.name },
      resolution,
      // Inconnu : aucune présélection (un candidat trop lointain serait une fausse correspondance).
      decision: resolution.status === 'unknown' ? null : preselect(resolution),
      confirmed: false,
      workoutCount: exercise.workoutCount,
      setCount: exercise.setCount,
    }
  })
}

export function historyItemStatus(item: HistoryReviewItem): HistoryReviewStatus {
  if (item.decision?.kind === 'ignore') return 'ignored'
  if (!item.decision) return 'unknown'
  if (
    !item.confirmed &&
    item.resolution.status !== 'sure' &&
    item.decision.exerciseId === item.resolution.exercise?.id
  ) {
    return 'check'
  }
  return 'ok'
}

export function summarizeHistoryReview(items: HistoryReviewItem[]) {
  const counts: Record<HistoryReviewStatus, number> = { ok: 0, check: 0, unknown: 0, ignored: 0 }
  for (const item of items) counts[historyItemStatus(item)] += 1
  return counts
}

/** Ordre d'affichage : à traiter d'abord (inconnus, à vérifier), puis le reste. */
export function sortHistoryItemsForReview(items: HistoryReviewItem[]): HistoryReviewItem[] {
  const rank: Record<HistoryReviewStatus, number> = { unknown: 0, check: 1, ignored: 2, ok: 3 }
  return [...items].sort((left, right) => rank[historyItemStatus(left)] - rank[historyItemStatus(right)])
}

/** Choix par nom lu, pour `buildHistoryWorkoutInsert`. */
export function historyChoices(items: HistoryReviewItem[]): (name: string) => HistoryExerciseChoice {
  const byName = new Map(items.map((item) => [item.key, item.decision]))
  return (name) => {
    const decision = byName.get(name)
    return decision?.kind === 'catalog'
      ? { exerciseId: decision.exerciseId, equipment: decision.equipment }
      : null
  }
}
