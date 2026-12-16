import { useMemo } from 'react'

import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import { mergeCoachLibraryTemplates } from '@/lib/coach/coach-session-templates'

/**
 * Bibliothèque de modèles de séance du coach (scope `coach`).
 *
 * `assignedTemplateIds` : modèles déjà posés dans le programme ouvert. Un ancien
 * programme peut référencer des séances perso : on les garde visibles dans la
 * bibliothèque pour ne pas « perdre » ce qui est déjà planifié.
 */
export function useCoachSessionTemplates(options?: {
  assignedTemplateIds?: Iterable<string>
  enabled?: boolean
}) {
  const coachQuery = useWorkoutTemplates({ scope: 'coach', enabled: options?.enabled })
  const assignedKey = [...(options?.assignedTemplateIds ?? [])].sort().join(',')
  const needsPersonal = assignedKey.length > 0
  const personalQuery = useWorkoutTemplates({
    scope: 'personal',
    enabled: (options?.enabled ?? true) && needsPersonal,
  })

  const data = useMemo(
    () =>
      mergeCoachLibraryTemplates(
        coachQuery.data ?? [],
        personalQuery.data ?? [],
        assignedKey ? assignedKey.split(',') : [],
      ),
    [coachQuery.data, personalQuery.data, assignedKey],
  )

  return {
    data,
    isLoading: coachQuery.isLoading,
    error: coachQuery.error,
  }
}
