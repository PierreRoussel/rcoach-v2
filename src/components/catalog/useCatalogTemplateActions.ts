import { useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'

import { useImportCatalogSessionTemplate } from '@/hooks/useCatalogSessionTemplates'
import { useEntitlement } from '@/hooks/useSubscription'
import {
  DEFAULT_GLOBAL_REST_SECONDS,
  templateToDraft,
  useWorkoutTemplates,
} from '@/hooks/useWorkoutTemplates'
import { useMyWorkouts } from '@/hooks/useWorkouts'
import {
  CATALOG_NOT_DEPLOYED_MESSAGE,
  CATALOG_PREMIUM_REQUIRED_MESSAGE,
  CatalogImportError,
} from '@/lib/catalog/catalog-import-errors'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import type { WorkoutTemplate } from '@/lib/graphql/operations'
import { FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'
import {
  countActiveTemplates,
  countTemplateUsageFromWorkouts,
  rankTemplatesByUsage,
  resolveFrozenTemplateIds,
} from '@/lib/subscription/template-access'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { DEFAULT_EMOM_COUNTDOWN_SECONDS } from '@/lib/workout/emom-store'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'

/** Ajout d'une séance du catalogue (plafond gratuit) et lancement direct sans copie. */
export function useCatalogTemplateActions() {
  const navigate = useNavigate()
  const importCatalog = useImportCatalogSessionTemplate()
  const { data: templates } = useWorkoutTemplates()
  const { data: workouts = [] } = useMyWorkouts()
  const { entitled: hasUnlimitedTemplates, isPremium } = useEntitlement('unlimited_templates')
  const startWorkoutFromTemplate = useActiveWorkoutStore((state) => state.startWorkoutFromTemplate)
  const startedAt = useActiveWorkoutStore((state) => state.startedAt)
  const cancelWorkout = useActiveWorkoutStore((state) => state.cancelWorkout)
  const currentSessionTitle = useActiveWorkoutStore((state) => state.title)
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const atTemplateLimit = useMemo(() => {
    if (!templates || hasUnlimitedTemplates) return false
    const ranked = rankTemplatesByUsage(templates, countTemplateUsageFromWorkouts(workouts))
    const frozen = resolveFrozenTemplateIds(ranked, isPremium)
    return countActiveTemplates(templates, frozen) >= FREE_WORKOUT_TEMPLATES
  }, [hasUnlimitedTemplates, isPremium, templates, workouts])

  async function addToMyTemplates(entry: Pick<CatalogSessionTemplateView, 'slug' | 'source' | 'isPremium'>) {
    if (entry.isPremium && !isPremium) {
      setError(CATALOG_PREMIUM_REQUIRED_MESSAGE)
      return
    }
    if (atTemplateLimit) {
      setLimitDialogOpen(true)
      return
    }
    if (entry.source === 'manifest') {
      setError(CATALOG_NOT_DEPLOYED_MESSAGE)
      return
    }
    setError(null)
    try {
      const created = await importCatalog.mutateAsync(entry.slug)
      await navigate({ to: '/app/sessions/$templateId', params: { templateId: created.id } })
    } catch (failure) {
      if (failure instanceof CatalogImportError && failure.capReached) {
        setLimitDialogOpen(true)
      }
      setError(failure instanceof Error ? failure.message : "Impossible d'ajouter le modèle.")
    }
  }

  /** Lance la séance du catalogue telle quelle : ne compte pas dans les modèles de l'utilisateur. */
  async function startNow(title: string, source: WorkoutTemplate, { abandonCurrent = false } = {}) {
    if (abandonCurrent) {
      await cancelWorkout()
    }
    const draft = templateToDraft(source)
    await startWorkoutFromTemplate(
      title,
      templateExercisesToActive(draft.exercises, draft.sessionMode),
      source.default_rest_seconds ?? DEFAULT_GLOBAL_REST_SECONDS,
      null,
      {
        sessionMode: draft.sessionMode,
        emom:
          draft.sessionMode === 'emom'
            ? {
                intervalSeconds: draft.emomIntervalSeconds,
                totalMinutes: draft.emomTotalMinutes,
                countdownSeconds: DEFAULT_EMOM_COUNTDOWN_SECONDS,
              }
            : undefined,
      },
    )
    await navigate({ to: '/app/workout/active' })
  }

  return {
    addToMyTemplates,
    startNow,
    hasActiveWorkout: Boolean(startedAt),
    isPremium,
    currentSessionTitle,
    isAdding: importCatalog.isPending,
    error,
    limitDialogOpen,
    setLimitDialogOpen,
  }
}
