import type { NhostClient } from '@nhost/nhost-js'

import {
  DELETE_WORKOUT_TEMPLATE,
  UPDATE_WORKOUT_TEMPLATE,
  type WorkoutTemplate,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { toTemplateDeployError } from '@/lib/graphql/schema-errors'
import { buildDuplicateTemplateName } from '@/lib/workout/duplicate-template-name'
import { insertTemplateExercises } from '@/lib/workout/insert-template-exercises'
import { insertWorkoutTemplateWithFallbacks } from '@/lib/workout/insert-workout-template'
import type { SessionMode } from '@/lib/workout/session-mode'
import { buildTemplateExerciseInsertObjects } from '@/lib/workout/template-insert'

type TemplateExerciseRows = Parameters<typeof buildTemplateExerciseInsertObjects>[1]

export type DuplicateWorkoutTemplateInput = {
  name: string
  folderName?: string | null
  defaultRestSeconds: number
  sessionMode: SessionMode
  emomIntervalSeconds: number
  emomTotalMinutes: number
  exercises: TemplateExerciseRows
  /**
   * Étape finale (ex. passage en scope coach) exécutée dans la même transaction
   * compensatoire : si elle échoue, le modèle créé est supprimé (P1-10).
   */
  finalize?: (templateId: string) => Promise<void>
}

export async function duplicateWorkoutTemplate(
  nhost: NhostClient,
  input: DuplicateWorkoutTemplateInput,
): Promise<WorkoutTemplate> {
  const name = input.name.trim() || buildDuplicateTemplateName('Séance')
  const folderName = input.folderName?.trim() || null

  const created = await insertWorkoutTemplateWithFallbacks(nhost, {
    name,
    defaultRestSeconds: input.defaultRestSeconds,
    sessionMode: input.sessionMode,
    emomIntervalSeconds: input.emomIntervalSeconds,
    emomTotalMinutes: input.emomTotalMinutes,
  })

  try {
    if (input.exercises.length > 0) {
      await insertTemplateExercises(
        nhost,
        created.id,
        input.exercises,
        input.defaultRestSeconds,
      )
    }

    if (folderName) {
      await graphqlRequest(nhost, UPDATE_WORKOUT_TEMPLATE, {
        id: created.id,
        name,
        folderName,
        defaultRestSeconds: input.defaultRestSeconds,
        sessionMode: input.sessionMode,
        emomIntervalSeconds:
          input.sessionMode === 'emom' ? input.emomIntervalSeconds : null,
        emomTotalMinutes: input.sessionMode === 'emom' ? input.emomTotalMinutes : null,
      })
    }

    if (input.finalize) {
      await input.finalize(created.id)
    }

    return {
      ...created,
      name,
      folder_name: folderName,
      default_rest_seconds: input.defaultRestSeconds,
      session_mode: input.sessionMode,
      emom_interval_seconds:
        input.sessionMode === 'emom' ? input.emomIntervalSeconds : null,
      emom_total_minutes: input.sessionMode === 'emom' ? input.emomTotalMinutes : null,
    }
  } catch (error) {
    await graphqlRequest(nhost, DELETE_WORKOUT_TEMPLATE, { id: created.id }).catch(
      () => undefined,
    )
    throw toTemplateDeployError(error)
  }
}
