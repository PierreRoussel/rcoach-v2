import type { TemplateExerciseDraft } from '@/hooks/useWorkoutTemplates'

const cache = new Map<string, TemplateExerciseDraft[]>()

export function rememberTemplateEditorExercises(
  templateId: string,
  exercises: TemplateExerciseDraft[],
) {
  cache.set(templateId, exercises)
}

export function recallTemplateEditorExercises(
  templateId: string,
): TemplateExerciseDraft[] | null {
  return cache.get(templateId) ?? null
}

/** Un modèle est en cours d'édition (lignes à remapper avec les noms du catalogue). */
export function hasTemplateEditorExercises(): boolean {
  return cache.size > 0
}

export function forgetTemplateEditorExercises(templateId: string) {
  cache.delete(templateId)
}

/** Remap des modèles en cours d'édition après fusion d'exercices. */
export function remapTemplateEditorExerciseCache(
  remap: (draft: TemplateExerciseDraft) => TemplateExerciseDraft,
) {
  for (const [templateId, exercises] of cache) {
    cache.set(templateId, exercises.map(remap))
  }
}
