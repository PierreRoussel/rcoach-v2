import { useMemo } from 'react'

import { useExerciseContent } from '@/hooks/useExerciseContent'
import { useAllExercises } from '@/hooks/useExercises'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { getExerciseDemoFileUrl } from '@/lib/storage/exercise-demo'
import { getExerciseIllustration } from '@/lib/workout/exercise-illustrations'
import { findCatalogOriginal } from '@/lib/workout/exercise-original'

export type VisualExercise = {
  exerciseId?: string | null
  exerciseName: string
  equipment?: string | null
}

/**
 * Image d'un exercice, la même partout (fiche, vue simplifiée, liste) :
 * photo ajoutée à la fiche, sinon dessin, sinon dessin de l'exercice d'origine.
 */
export function useExerciseVisual(exercise: VisualExercise | null | undefined, enabled = true) {
  const { nhost } = useAuth()
  const { data: content } = useExerciseContent(exercise?.exerciseId ?? undefined, enabled)
  const own = useMemo(
    () => getExerciseIllustration(exercise?.exerciseName, exercise?.equipment),
    [exercise?.exerciseName, exercise?.equipment],
  )
  const { data: catalog } = useAllExercises({ enabled: enabled && Boolean(exercise) && !own })
  const illustration = useMemo(() => {
    if (own || !exercise) return own
    const original = findCatalogOriginal(exercise, catalog)
    return original ? getExerciseIllustration(original.name, exercise.equipment ?? original.equipment) : null
  }, [catalog, exercise, own])

  return { photoUrl: getExerciseDemoFileUrl(nhost, content?.demo_poster_file_id), illustration }
}
