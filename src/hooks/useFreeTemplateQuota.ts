import { useEntitlement } from '@/hooks/useSubscription'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import { resolveFreeTemplateQuota } from '@/lib/subscription/template-access'

/**
 * Plafond de modèles de l'offre gratuite. Le trigger `enforce_free_workout_template_cap`
 * compte tous les modèles de l'utilisateur, séances perso ET bibliothèque coach : compter
 * une seule liste laisse passer une création que le serveur refusera.
 */
export function useFreeTemplateQuota(options?: { enabled?: boolean }) {
  const enabled = options?.enabled ?? true
  const {
    entitled: hasUnlimitedTemplates,
    isPremium,
    isLoading: entitlementLoading,
  } = useEntitlement('unlimited_templates')
  const { data: personalTemplates } = useWorkoutTemplates({ enabled, scope: 'personal' })
  const { data: coachTemplates } = useWorkoutTemplates({ enabled, scope: 'coach' })

  return {
    ...resolveFreeTemplateQuota({
      personalTemplates,
      coachTemplates,
      hasUnlimitedTemplates,
      entitlementLoading,
    }),
    hasUnlimitedTemplates,
    isPremium,
  }
}
