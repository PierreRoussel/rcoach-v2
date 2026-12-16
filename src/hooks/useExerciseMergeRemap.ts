import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'

import {
  EXERCISE_MERGE_MAP_QUERY_KEY,
  useAllExercises,
  useExerciseMergeMap,
} from '@/hooks/useExercises'
import { db } from '@/lib/db/dexie'
import { subscribeMergeMapSchemaEvents } from '@/lib/graphql/exercise-merge-map-request'
import { IMPORT_DRAFT_TTL_MS } from '@/lib/session-import/import-draft-store'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import {
  buildExerciseMergeMap,
  remapActiveWorkoutDraft,
  remapExerciseIdsDeep,
  remapTemplateExerciseDraft,
  setCurrentExerciseMergeMap,
} from '@/lib/workout/exercise-merge-map'
import { remapTemplateEditorExerciseCache } from '@/lib/workout/template-editor-exercise-cache'

/**
 * Remap des anciens ids (fusion d'exercices) dans tous les stores locaux :
 * brouillon de séance (+ lineup source), brouillons d'import ≤ 7 j, cache de
 * l'éditeur de modèle ; la file de synchro et le démarrage prescrit lisent la
 * map courante. Jamais de dialogue « mettre à jour le modèle ? ».
 */
export function useExerciseMergeRemap() {
  const queryClient = useQueryClient()
  const { data: exercises = [] } = useAllExercises()
  const { data: mergeRows = [], dataUpdatedAt, refetch } = useExerciseMergeMap()
  const hydrate = useActiveWorkoutStore((state) => state.hydrate)
  const applyExerciseRemap = useActiveWorkoutStore((state) => state.applyExerciseRemap)
  const draftExerciseIds = useActiveWorkoutStore((state) =>
    state.exercises.map((entry) => entry.exerciseId).join('|'),
  )
  const refetchedForIdsRef = useRef<string | null>(null)

  const mergeMap = useMemo(() => buildExerciseMergeMap(mergeRows), [mergeRows])

  useEffect(() => {
    setCurrentExerciseMergeMap(mergeMap)
  }, [mergeMap])

  // Colonnes figées revérifiées / apparues : on relance la map (le remap suit).
  useEffect(
    () =>
      subscribeMergeMapSchemaEvents(() => {
        void queryClient.invalidateQueries({ queryKey: EXERCISE_MERGE_MAP_QUERY_KEY })
      }),
    [queryClient],
  )

  // Un id du brouillon absent du catalogue : fusion probable, refetch immédiat (une fois par jeu d'ids).
  useEffect(() => {
    if (exercises.length === 0 || !draftExerciseIds) {
      return
    }
    const known = new Set(exercises.map((exercise) => exercise.id))
    const missing = draftExerciseIds
      .split('|')
      .some((id) => id && !known.has(id) && !mergeMap.has(id))
    if (missing && refetchedForIdsRef.current !== draftExerciseIds) {
      refetchedForIdsRef.current = draftExerciseIds
      void refetch()
    }
  }, [draftExerciseIds, exercises, mergeMap, refetch])

  useEffect(() => {
    if (exercises.length === 0 || mergeMap.size === 0) {
      return
    }
    const catalogById = new Map(exercises.map((exercise) => [exercise.id, exercise]))

    remapTemplateEditorExerciseCache((draft) =>
      remapTemplateExerciseDraft(draft, catalogById, mergeMap),
    )

    void (async () => {
      // Séance chargée en mémoire : remap sur l'état du store (les saisies en cours ne sont pas écrasées).
      const remappedInMemory = await applyExerciseRemap((draft) =>
        remapActiveWorkoutDraft(draft, catalogById, mergeMap),
      )
      if (!remappedInMemory && !useActiveWorkoutStore.getState().startedAt) {
        // Pas encore hydraté : brouillon Dexie remappé puis chargé.
        const draftRow = await db.activeDraft.get('current')
        if (draftRow?.exercises?.length) {
          const remapped = remapActiveWorkoutDraft(draftRow, catalogById, mergeMap)
          if (remapped !== draftRow) {
            await db.activeDraft.put(remapped)
            await hydrate()
          }
        }
      }

      const minUpdatedAt = Date.now() - IMPORT_DRAFT_TTL_MS
      const importDrafts = await db.importDrafts.where('updatedAt').aboveOrEqual(minUpdatedAt).toArray()
      for (const importDraft of importDrafts) {
        const payload = remapExerciseIdsDeep(importDraft.payload, mergeMap)
        if (payload !== importDraft.payload) {
          // updatedAt inchangé : le remap ne prolonge pas la durée de vie du brouillon.
          await db.importDrafts.update(importDraft.id, { payload })
        }
      }
    })()
  }, [exercises, mergeMap, dataUpdatedAt, hydrate, applyExerciseRemap])
}
