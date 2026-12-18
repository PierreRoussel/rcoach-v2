import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { graphqlRequest } from '@/lib/graphql/request'
import { fetchAiImportQuota } from '@/lib/session-import/extract-session'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  normalizeImportName,
  type ImportAlias,
} from '@/lib/session-import/resolve-exercises'
import {
  mergeImportAliases,
  readLocalImportAliases,
  saveLocalImportAliases,
} from '@/lib/session-import/local-import-aliases'

export const LIST_EXERCISE_IMPORT_ALIASES = `
  query ListExerciseImportAliases {
    exercise_import_aliases {
      alias_normalized
      exercise_id
      equipment
    }
  }
`

export const UPSERT_EXERCISE_IMPORT_ALIASES = `
  mutation UpsertExerciseImportAliases($objects: [exercise_import_aliases_insert_input!]!) {
    insert_exercise_import_aliases(
      objects: $objects
      on_conflict: {
        constraint: exercise_import_aliases_user_alias_key
        update_columns: [exercise_id, equipment]
      }
    ) {
      affected_rows
    }
  }
`

/**
 * Dictionnaire d'alias de l'utilisateur : copie serveur + copie locale (la
 * locale gagne : c'est le dernier choix fait sur cet appareil). Serveur
 * indisponible (hors ligne, migration absente) : copie locale seule.
 */
export function useImportAliases() {
  const { nhost, isAuthenticated, user } = useAuth()
  return useQuery({
    queryKey: ['exercise-import-aliases', user?.id],
    enabled: isAuthenticated && Boolean(user?.id),
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<ImportAlias[]> => {
      const local = readLocalImportAliases(user?.id)
      try {
        const data = await graphqlRequest<{ exercise_import_aliases: ImportAlias[] }>(
          nhost,
          LIST_EXERCISE_IMPORT_ALIASES,
        )
        return mergeImportAliases(data.exercise_import_aliases, local)
      } catch {
        return local
      }
    },
  })
}

export function buildAliasObjects(
  corrections: Array<{ rawName: string; exerciseId: string; equipment: string | null }>,
) {
  const byAlias = new Map<string, { alias_normalized: string; exercise_id: string; equipment: string | null }>()
  for (const correction of corrections) {
    const alias = normalizeImportName(correction.rawName).slice(0, 120)
    if (!alias) continue
    byAlias.set(alias, {
      alias_normalized: alias,
      exercise_id: correction.exerciseId,
      equipment: correction.equipment,
    })
  }
  return [...byAlias.values()]
}

/** Apprentissage : chaque correction validée devient « sûre » au prochain import. */
export function useSaveImportAliases() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (
      corrections: Array<{ rawName: string; exerciseId: string; equipment: string | null }>,
    ) => {
      const objects = buildAliasObjects(corrections)
      if (objects.length === 0) return
      // Local d'abord : le choix est retenu même si le serveur échoue.
      saveLocalImportAliases(user?.id, objects)
      await graphqlRequest(nhost, UPSERT_EXERCISE_IMPORT_ALIASES, { objects })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['exercise-import-aliases'] })
    },
  })
}

export const AI_IMPORT_QUOTA_KEY = 'ai-import-quota'

/** Quota d'imports IA restant (gratuit : 1 à vie ; Premium : 30/mois). */
export function useAiImportQuota() {
  const { nhost, isAuthenticated, user } = useAuth()
  return useQuery({
    queryKey: [AI_IMPORT_QUOTA_KEY, user?.id],
    enabled: isAuthenticated && Boolean(user?.id),
    staleTime: 60_000,
    queryFn: () => fetchAiImportQuota(nhost),
  })
}
