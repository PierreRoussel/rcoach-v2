import { FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'

export type TemplateUsageEntry = {
  id: string
  usageCount: number
  updatedAt: string
}

export function countTemplateUsageFromWorkouts(
  workouts: Array<{ workout_template_id?: string | null }>,
): Map<string, number> {
  const counts = new Map<string, number>()

  for (const workout of workouts) {
    const templateId = workout.workout_template_id
    if (!templateId) {
      continue
    }

    counts.set(templateId, (counts.get(templateId) ?? 0) + 1)
  }

  return counts
}

export function rankTemplatesByUsage(
  templates: Array<{ id: string; updated_at: string }>,
  usageByTemplateId: Map<string, number>,
): TemplateUsageEntry[] {
  return [...templates]
    .map((template) => ({
      id: template.id,
      usageCount: usageByTemplateId.get(template.id) ?? 0,
      updatedAt: template.updated_at,
    }))
    .sort((left, right) => {
      if (right.usageCount !== left.usageCount) {
        return right.usageCount - left.usageCount
      }

      return right.updatedAt.localeCompare(left.updatedAt)
    })
}

export function resolveFrozenTemplateIds(
  rankedTemplates: TemplateUsageEntry[],
  isPremium: boolean,
  maxActive = FREE_WORKOUT_TEMPLATES,
): Set<string> {
  if (isPremium || rankedTemplates.length <= maxActive) {
    return new Set()
  }

  const activeIds = new Set(rankedTemplates.slice(0, maxActive).map((entry) => entry.id))

  return new Set(
    rankedTemplates
      .filter((entry) => !activeIds.has(entry.id))
      .map((entry) => entry.id),
  )
}

export function isTemplateFrozen(
  templateId: string,
  frozenIds: Set<string>,
): boolean {
  return frozenIds.has(templateId)
}

export function countActiveTemplates(
  templates: Array<{ id: string }>,
  frozenIds: Set<string>,
): number {
  return templates.filter((template) => !frozenIds.has(template.id)).length
}

/**
 * Modèles possédés, toutes bibliothèques confondues (perso + coach) : c'est ce que compte
 * le trigger `enforce_free_workout_template_cap`. Dédoublonné par id, car sans la migration
 * `scope` les deux listes renvoient le même jeu.
 */
export function countOwnedTemplates(
  ...lists: Array<ReadonlyArray<{ id: string }> | undefined>
): number {
  const ids = new Set<string>()
  for (const list of lists) {
    for (const template of list ?? []) {
      ids.add(template.id)
    }
  }
  return ids.size
}

/** Vrai quand une création serait refusée par le plafond de l'offre gratuite. */
export function isAtFreeTemplateCap(
  ownedCount: number,
  hasUnlimitedTemplates: boolean,
  maxTemplates = FREE_WORKOUT_TEMPLATES,
): boolean {
  return !hasUnlimitedTemplates && ownedCount >= maxTemplates
}

export type FreeTemplateQuota = {
  /** Modèles possédés, perso + coach. */
  ownedCount: number
  /** Valeur affichée « x / 6 » : bornée au plafond (les modèles gelés n'y ajoutent rien). */
  quotaUsed: number
  /** Une création serait refusée par le serveur. */
  atTemplateLimit: boolean
}

/**
 * Quota de l'offre gratuite tel que l'applique le serveur. Tant que l'abonnement charge,
 * on ne bloque pas (un Premium ne doit pas voir la limite à tort : le serveur tranche).
 */
export function resolveFreeTemplateQuota({
  personalTemplates,
  coachTemplates,
  hasUnlimitedTemplates,
  entitlementLoading = false,
  maxTemplates = FREE_WORKOUT_TEMPLATES,
}: {
  personalTemplates?: ReadonlyArray<{ id: string }>
  coachTemplates?: ReadonlyArray<{ id: string }>
  hasUnlimitedTemplates: boolean
  entitlementLoading?: boolean
  maxTemplates?: number
}): FreeTemplateQuota {
  const ownedCount = countOwnedTemplates(personalTemplates, coachTemplates)
  return {
    ownedCount,
    quotaUsed: Math.min(ownedCount, maxTemplates),
    atTemplateLimit:
      !entitlementLoading &&
      isAtFreeTemplateCap(ownedCount, hasUnlimitedTemplates, maxTemplates),
  }
}
