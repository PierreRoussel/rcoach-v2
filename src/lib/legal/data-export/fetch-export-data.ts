import type { NhostClient } from '@nhost/nhost-js'
import type { StoredSession } from '@nhost/nhost-js/session'

import {
  EXPORT_MY_ACTIVITIES,
  EXPORT_MY_BADGES,
  EXPORT_MY_FEED_POSTS,
  EXPORT_MY_FOOD_FAVORITES,
  EXPORT_MY_FOODS,
  EXPORT_MY_FRIENDSHIPS,
  EXPORT_MY_MEAL_LOG,
  EXPORT_MY_SCHEDULED_SESSIONS,
  EXPORT_MY_SINGLETONS,
  EXPORT_MY_SUBSCRIPTIONS,
  EXPORT_MY_WAIST_ENTRIES,
  EXPORT_MY_WEIGHT_ENTRIES,
  EXPORT_MY_WORKOUT_TEMPLATES,
  EXPORT_MY_WORKOUTS,
  GET_MY_HEART_RATE_SETTINGS,
} from '@/lib/graphql/operations'
import { fetchMyProfile } from '@/lib/graphql/profile-request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { readPrivateData } from '@/lib/cycle/private-store'
import { requestWithAdjustmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequestWithPlannedLoads } from '@/lib/graphql/planned-loads-request'
import { graphqlRequest } from '@/lib/graphql/request'
import { groupClassApi } from '@/lib/group-class/api'
import { GroupClassError } from '@/lib/group-class/errors'
import { readLocalHealthDataConsentAt } from '@/lib/health/health-data-consent'
import type { ExportAccount, RawExportData } from '@/lib/legal/data-export/export-types'

/** Taille de page par défaut des listes (lignes simples). */
export const EXPORT_PAGE_SIZE = 500
/** Séances et modèles embarquent exercices et séries : pages plus petites. */
export const EXPORT_NESTED_PAGE_SIZE = 50
/** Garde-fou contre une boucle infinie si le serveur ignorait `offset`. */
const MAX_PAGES = 2000

export type ExportProgress = {
  /** Étape en cours (libellé affiché). */
  label: string
  completedSteps: number
  totalSteps: number
}

/** Lit toutes les pages d'une liste jusqu'à une page incomplète. */
export async function fetchAllPages<T>(
  fetchPage: (limit: number, offset: number) => Promise<T[]>,
  pageSize: number,
): Promise<T[]> {
  const rows: T[] = []
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const batch = await fetchPage(pageSize, page * pageSize)
    rows.push(...batch)
    if (batch.length < pageSize) {
      return rows
    }
  }
  throw new Error("Trop de données à exporter d'un coup. Contactez le support.")
}

export function toExportAccount(user: StoredSession['user']): ExportAccount {
  return {
    id: user?.id ?? '',
    email: user?.email ?? null,
    display_name: user?.displayName ?? null,
    locale: user?.locale ?? null,
    email_verified: user?.emailVerified ?? null,
    created_at: user?.createdAt ?? null,
  }
}

type ListKey = Exclude<
  keyof RawExportData,
  | 'account'
  | 'profile'
  | 'heart_rate_settings'
  | 'measurements'
  | 'weight_goal'
  | 'nutrition_settings'
  | 'local_health_data_consent_at'
  | 'local_private_data'
  | 'group_classes'
  | 'activities'
>

const LIST_STEPS: Array<{
  key: ListKey
  label: string
  query: string
  pageSize: number
}> = [
  { key: 'weight_entries', label: 'Pesées', query: EXPORT_MY_WEIGHT_ENTRIES, pageSize: EXPORT_PAGE_SIZE },
  { key: 'waist_entries', label: 'Tours de taille', query: EXPORT_MY_WAIST_ENTRIES, pageSize: EXPORT_PAGE_SIZE },
  { key: 'workouts', label: 'Séances et séries', query: EXPORT_MY_WORKOUTS, pageSize: EXPORT_NESTED_PAGE_SIZE },
  { key: 'meal_log', label: 'Journal alimentaire', query: EXPORT_MY_MEAL_LOG, pageSize: EXPORT_PAGE_SIZE },
  { key: 'custom_foods', label: 'Aliments créés', query: EXPORT_MY_FOODS, pageSize: EXPORT_PAGE_SIZE },
  { key: 'food_favorites', label: 'Aliments favoris', query: EXPORT_MY_FOOD_FAVORITES, pageSize: EXPORT_PAGE_SIZE },
  { key: 'workout_templates', label: 'Modèles de séance', query: EXPORT_MY_WORKOUT_TEMPLATES, pageSize: EXPORT_NESTED_PAGE_SIZE },
  { key: 'scheduled_sessions', label: 'Planning', query: EXPORT_MY_SCHEDULED_SESSIONS, pageSize: EXPORT_PAGE_SIZE },
  { key: 'friendships', label: 'Amis', query: EXPORT_MY_FRIENDSHIPS, pageSize: EXPORT_PAGE_SIZE },
  { key: 'feed_posts', label: 'Publications', query: EXPORT_MY_FEED_POSTS, pageSize: EXPORT_PAGE_SIZE },
  { key: 'badges', label: 'Badges', query: EXPORT_MY_BADGES, pageSize: EXPORT_PAGE_SIZE },
  { key: 'subscriptions', label: 'Abonnement', query: EXPORT_MY_SUBSCRIPTIONS, pageSize: EXPORT_PAGE_SIZE },
]

/** Cours collectifs : réservations et cours publiés. Schéma non déployé → rien à exporter. */
async function fetchGroupClasses(nhost: NhostClient) {
  try {
    return await groupClassApi.exportData(nhost)
  } catch (error) {
    if (error instanceof GroupClassError) return null
    throw error
  }
}

/** Autres sports (course, yoga…), reliés aux séances par `workout_id`. Table non déployée → rien. */
async function fetchActivities(nhost: NhostClient, userId: string) {
  try {
    return await fetchAllPages(async (limit, offset) => {
      const data = await graphqlRequest<{ rows: Array<Record<string, unknown>> }>(nhost, EXPORT_MY_ACTIVITIES, {
        userId,
        limit,
        offset,
      })
      return data.rows
    }, EXPORT_PAGE_SIZE)
  } catch (error) {
    if (isGraphqlMissingFieldError(error, 'workout_activities')) return []
    throw error
  }
}

/** Profil + réglages (une ligne chacun) + listes paginées. */
export const EXPORT_TOTAL_STEPS = 2 + LIST_STEPS.length

/** Réglages FC : migration parfois absente, on n'en fait pas un échec d'export. */
async function fetchHeartRateSettings(nhost: NhostClient, userId: string) {
  try {
    const data = await graphqlRequest<{ profile_heart_rate_settings: Array<Record<string, unknown>> }>(
      nhost,
      GET_MY_HEART_RATE_SETTINGS,
      { userId },
    )
    return data.profile_heart_rate_settings[0] ?? null
  } catch {
    return null
  }
}

/**
 * Lit toutes les données de l'utilisateur connecté, domaine par domaine.
 * Chaque requête filtre sur `userId` (jamais les données d'un athlète ou d'un ami).
 */
export async function fetchMyExportData(
  nhost: NhostClient,
  user: NonNullable<StoredSession['user']>,
  onProgress?: (progress: ExportProgress) => void,
): Promise<RawExportData> {
  const userId = user.id
  let completedSteps = 0
  const report = (label: string) =>
    onProgress?.({ label, completedSteps, totalSteps: EXPORT_TOTAL_STEPS })

  report('Profil')
  const [profile, heartRateSettings] = await Promise.all([
    fetchMyProfile(nhost, userId),
    fetchHeartRateSettings(nhost, userId),
  ])
  completedSteps += 1

  report('Objectifs et réglages')
  const singletons = await graphqlRequest<{
    user_measurements: Array<Record<string, unknown>>
    weight_goals: Array<Record<string, unknown>>
    nutrition_settings: Array<Record<string, unknown>>
  }>(nhost, EXPORT_MY_SINGLETONS, { userId })
  completedSteps += 1

  const lists = {} as Pick<RawExportData, ListKey>
  for (const step of LIST_STEPS) {
    report(step.label)
    const rows = await fetchAllPages(async (limit, offset) => {
      const data = await requestWithAdjustmentFallback(
        (query, variables) => graphqlRequestWithPlannedLoads<{ rows: unknown[] }>(nhost, query, variables),
        step.query,
        { userId, limit, offset },
      )
      return data.rows
    }, step.pageSize)
    ;(lists as Record<ListKey, unknown[]>)[step.key] = rows
    completedSteps += 1
  }
  report('Terminé')

  return {
    account: toExportAccount(user),
    profile: (profile as Record<string, unknown> | null) ?? null,
    heart_rate_settings: heartRateSettings,
    measurements: singletons.user_measurements[0] ?? null,
    weight_goal: singletons.weight_goals[0] ?? null,
    nutrition_settings: singletons.nutrition_settings[0] ?? null,
    ...lists,
    activities: await fetchActivities(nhost, userId),
    group_classes: await fetchGroupClasses(nhost),
    local_private_data: await readPrivateData(userId),
    local_health_data_consent_at: readLocalHealthDataConsentAt(),
  }
}
