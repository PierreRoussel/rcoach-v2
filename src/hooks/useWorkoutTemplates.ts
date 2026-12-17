import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  DELETE_PROGRAM_SESSIONS_BY_TEMPLATE,
  DELETE_WORKOUT_TEMPLATE,
  DELETE_WORKOUT_TEMPLATE_EXERCISES,
  GET_WORKOUT_TEMPLATE,
  INSERT_WORKOUT_TEMPLATE,
  LIST_MY_WORKOUT_TEMPLATES,
  LIST_MY_WORKOUT_TEMPLATES_LEGACY,
  SET_WORKOUT_TEMPLATE_SCOPE,
  UPDATE_WORKOUT_TEMPLATE,
  type Exercise,
  type WorkoutTemplate,
  type WorkoutTemplateScope,
} from '@/lib/graphql/operations'
import { toProgramSessionError } from '@/lib/coach/program-session-errors'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequest } from '@/lib/graphql/request'
import { buildDuplicateTemplateName } from '@/lib/workout/duplicate-template-name'
import { duplicateWorkoutTemplate } from '@/lib/workout/duplicate-workout-template'
import { insertTemplateExercises } from '@/lib/workout/insert-template-exercises'
import { defaultLineEquipment } from '@/lib/workout/exercise-instance-key'
import { createLineKey } from '@/lib/workout/line-key'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  DEFAULT_EMOM_INTERVAL_SECONDS,
  DEFAULT_SESSION_MODE,
  normalizeSessionMode,
  type SessionMode,
} from '@/lib/workout/session-mode'

export type TemplateSetType = 'normal' | 'warmup' | 'failure'

export type TemplateSetDraft = {
  setIndex: number
  setType?: TemplateSetType
  weightKg: number | null
  reps: number | null
  durationSeconds?: number | null
  restSeconds: number
  usesGlobalRest: boolean
  targetRpe?: number | null
  /** Borne haute d'une fourchette (« 8-12 » → reps 8, repsMax 12). */
  repsMax?: number | null
  /** Tempo 4 caractères (« 3110 », « 20X0 »). */
  tempo?: string | null
  targetPercent1rm?: number | null
  isAmrap?: boolean
  distanceM?: number | null
}

export type TemplateExerciseDraft = {
  /** Identité locale de la ligne (uuid client, jamais envoyé à Hasura). */
  lineKey?: string
  exerciseId: string
  exerciseName: string
  exerciseNameFr?: string | null
  muscleGroup: string | null
  /** Muscles secondaires (pondérés, voir MUSCLE_ROLE_WEIGHTS). */
  secondaryMuscleGroups?: string[] | null
  equipment: string | null
  trackingMode?: string | null
  supersetId: number | null
  emomGroupId?: number | null
  targetReps?: number | null
  targetWeightKg?: number | null
  notes?: string | null
  defaultRestSeconds: number
  sets: TemplateSetDraft[]
}

export type TemplateDraft = {
  sessionMode: SessionMode
  emomIntervalSeconds: number
  emomTotalMinutes: number
  exercises: TemplateExerciseDraft[]
}

export const DEFAULT_GLOBAL_REST_SECONDS = 90

export function isGraphqlTemplatesMissingError(error: unknown) {
  if (!(error instanceof Error)) {
    return false
  }

  return (
    error.message.includes("workout_templates") &&
    error.message.includes('query_root')
  )
}

/**
 * Modèles de séance de l'utilisateur pour un `scope` :
 * - `personal` (défaut) : séances perso de l'app athlète ;
 * - `coach` : bibliothèque du coach, utilisée pour construire des programmes.
 */
export function useWorkoutTemplates(options?: {
  enabled?: boolean
  scope?: WorkoutTemplateScope
}) {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id
  const scope = options?.scope ?? 'personal'
  const queryEnabled = (options?.enabled ?? true) && isAuthenticated && Boolean(userId)

  return useQuery({
    queryKey: ['workout-templates', userId, { scope }],
    enabled: queryEnabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      try {
        const data = await graphqlRequestWithLineEquipmentFallback<{
          workout_templates: WorkoutTemplate[]
        }>(nhost, LIST_MY_WORKOUT_TEMPLATES, { scope })
        return data.workout_templates
      } catch (error) {
        if (!isGraphqlMissingFieldError(error, 'scope')) {
          throw error
        }
        // Migration `scope` pas encore appliquée : un seul jeu de modèles.
        const data = await graphqlRequestWithLineEquipmentFallback<{
          workout_templates: WorkoutTemplate[]
        }>(nhost, LIST_MY_WORKOUT_TEMPLATES_LEGACY)
        return data.workout_templates
      }
    },
  })
}

/** Range un modèle dans la bibliothèque coach (ou le rend aux séances perso). */
export async function setWorkoutTemplateScope(
  nhost: Parameters<typeof graphqlRequest>[0],
  templateId: string,
  scope: WorkoutTemplateScope,
) {
  try {
    await graphqlRequest(nhost, SET_WORKOUT_TEMPLATE_SCOPE, { id: templateId, scope })
  } catch (error) {
    if (!isGraphqlMissingFieldError(error, 'scope')) {
      throw error
    }
  }
}

export function useWorkoutTemplate(templateId: string) {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['workout-templates', templateId],
    enabled: isAuthenticated && Boolean(templateId),
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        workout_templates_by_pk: WorkoutTemplate | null
      }>(nhost, GET_WORKOUT_TEMPLATE, { id: templateId })
      return data.workout_templates_by_pk
    },
  })
}

export function templateToDraft(template: WorkoutTemplate): TemplateDraft {
  const templateDefaultRestSeconds =
    template.default_rest_seconds ?? DEFAULT_GLOBAL_REST_SECONDS
  const sessionMode = normalizeSessionMode(template.session_mode)

  return {
    sessionMode,
    emomIntervalSeconds:
      template.emom_interval_seconds ?? DEFAULT_EMOM_INTERVAL_SECONDS,
    emomTotalMinutes: template.emom_total_minutes ?? 12,
    exercises: template.workout_template_exercises.flatMap((entry) => {
      const exerciseId = entry.exercise?.id ?? entry.exercise_id ?? null
      if (!exerciseId) {
        return []
      }

      const exerciseDefaultRestSeconds =
        entry.default_rest_seconds ?? templateDefaultRestSeconds

      return [
        {
          exerciseId,
          exerciseName: entry.exercise?.name ?? 'Exercice',
          exerciseNameFr: entry.exercise?.name_fr ?? null,
          muscleGroup: entry.exercise?.muscle_group ?? null,
          secondaryMuscleGroups: entry.exercise?.secondary_muscle_groups ?? [],
          equipment: entry.equipment ?? entry.exercise?.equipment ?? null,
          trackingMode:
            entry.tracking_mode ?? entry.exercise?.tracking_mode ?? null,
          supersetId: entry.superset_id ?? null,
          emomGroupId: entry.emom_group_id ?? null,
          targetReps: entry.target_reps ?? null,
          targetWeightKg: entry.target_weight_kg ?? null,
          notes: entry.notes ?? null,
          defaultRestSeconds: exerciseDefaultRestSeconds,
          sets: (entry.workout_template_sets ?? []).map((set) => ({
            setIndex: set.set_index,
            setType: normalizeTemplateSetType(set.set_type),
            weightKg: set.weight_kg,
            reps: set.reps,
            durationSeconds: set.duration_seconds ?? null,
            restSeconds: set.rest_seconds,
            usesGlobalRest: set.rest_seconds === exerciseDefaultRestSeconds,
            targetRpe: set.target_rpe ?? null,
            repsMax: set.reps_max ?? null,
            tempo: set.tempo ?? null,
            targetPercent1rm: set.target_percent_1rm ?? null,
            isAmrap: set.is_amrap ?? false,
            distanceM: set.distance_m ?? null,
          })),
        },
      ]
    }),
  }
}

export function useCreateWorkoutTemplate() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      name,
      defaultRestSeconds = DEFAULT_GLOBAL_REST_SECONDS,
      sessionMode = DEFAULT_SESSION_MODE,
      emomIntervalSeconds = DEFAULT_EMOM_INTERVAL_SECONDS,
      emomTotalMinutes = 12,
      exercises = [],
      scope = 'personal',
    }: {
      name: string
      defaultRestSeconds?: number
      sessionMode?: SessionMode
      emomIntervalSeconds?: number
      emomTotalMinutes?: number
      exercises?: TemplateExerciseDraft[]
      scope?: WorkoutTemplateScope
    }) => {
      const data = await graphqlRequest<{
        insert_workout_templates_one: WorkoutTemplate
      }>(nhost, INSERT_WORKOUT_TEMPLATE, {
        object: {
          name,
          default_rest_seconds: defaultRestSeconds,
          session_mode: sessionMode,
          emom_interval_seconds:
            sessionMode === 'emom' ? emomIntervalSeconds : null,
          emom_total_minutes: sessionMode === 'emom' ? emomTotalMinutes : null,
        },
      })

      const template = data.insert_workout_templates_one

      if (scope !== 'personal') {
        await setWorkoutTemplateScope(nhost, template.id, scope)
      }

      if (exercises.length > 0) {
        await insertTemplateExercises(nhost, template.id, exercises)
      }

      return template
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['workout-templates'] })
    },
  })
}

export function useCreateEmptyWorkoutTemplate() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      name,
      sessionMode = DEFAULT_SESSION_MODE,
      emomIntervalSeconds = DEFAULT_EMOM_INTERVAL_SECONDS,
      emomTotalMinutes = 12,
      scope = 'personal',
    }: {
      name: string
      sessionMode?: SessionMode
      emomIntervalSeconds?: number
      emomTotalMinutes?: number
      scope?: WorkoutTemplateScope
    }) => {
      const data = await graphqlRequest<{
        insert_workout_templates_one: WorkoutTemplate
      }>(nhost, INSERT_WORKOUT_TEMPLATE, {
        object: {
          name,
          session_mode: sessionMode,
          emom_interval_seconds:
            sessionMode === 'emom' ? emomIntervalSeconds : null,
          emom_total_minutes: sessionMode === 'emom' ? emomTotalMinutes : null,
        },
      })
      const template = data.insert_workout_templates_one
      if (scope !== 'personal') {
        await setWorkoutTemplateScope(nhost, template.id, scope)
      }
      return template
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['workout-templates'] })
    },
  })
}

export function useSaveWorkoutTemplate() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      templateId,
      name,
      folderName,
      defaultRestSeconds,
      sessionMode = DEFAULT_SESSION_MODE,
      emomIntervalSeconds = DEFAULT_EMOM_INTERVAL_SECONDS,
      emomTotalMinutes = 12,
      exercises,
    }: {
      templateId: string
      name: string
      folderName?: string | null
      defaultRestSeconds: number
      sessionMode?: SessionMode
      emomIntervalSeconds?: number
      emomTotalMinutes?: number
      exercises: TemplateExerciseDraft[]
    }) => {
      const normalizedFolderName = folderName?.trim() || null

      await graphqlRequest(nhost, UPDATE_WORKOUT_TEMPLATE, {
        id: templateId,
        name,
        folderName: normalizedFolderName,
        defaultRestSeconds,
        sessionMode,
        emomIntervalSeconds: sessionMode === 'emom' ? emomIntervalSeconds : null,
        emomTotalMinutes: sessionMode === 'emom' ? emomTotalMinutes : null,
      })
      await graphqlRequest(nhost, DELETE_WORKOUT_TEMPLATE_EXERCISES, {
        templateId,
      })
      if (exercises.length > 0) {
        await insertTemplateExercises(nhost, templateId, exercises)
      }
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['workout-templates'] })
      await queryClient.invalidateQueries({
        queryKey: ['workout-templates', variables.templateId],
      })
    },
  })
}

export function useDeleteWorkoutTemplate() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (templateId: string) => {
      // program_sessions.workout_template_id is ON DELETE RESTRICT
      try {
        await graphqlRequest(nhost, DELETE_PROGRAM_SESSIONS_BY_TEMPLATE, {
          templateId,
        })
      } catch (error) {
        throw toProgramSessionError(error)
      }
      await graphqlRequest(nhost, DELETE_WORKOUT_TEMPLATE, { id: templateId })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['workout-templates'] })
      await queryClient.invalidateQueries({ queryKey: ['coach-programs'] })
      await queryClient.invalidateQueries({ queryKey: ['coach'] })
    },
  })
}

/**
 * Duplique un modèle. `scope` : bibliothèque de la copie (« coach » depuis l'éditeur
 * de programme, pour ne pas polluer les séances perso).
 * `keepName` : garde le nom d'origine (copie vers une autre bibliothèque).
 */
export function useDuplicateWorkoutTemplate(options?: {
  scope?: WorkoutTemplateScope
  keepName?: boolean
}) {
  const scope = options?.scope ?? 'personal'
  const keepName = options?.keepName ?? false
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (template: WorkoutTemplate) => {
      const draft = templateToDraft(template)
      const defaultRestSeconds =
        template.default_rest_seconds ?? DEFAULT_GLOBAL_REST_SECONDS

      const created = await duplicateWorkoutTemplate(nhost, {
        name: keepName ? template.name : buildDuplicateTemplateName(template.name),
        folderName: template.folder_name ?? null,
        defaultRestSeconds,
        sessionMode: draft.sessionMode,
        emomIntervalSeconds: draft.emomIntervalSeconds,
        emomTotalMinutes: draft.emomTotalMinutes,
        exercises: draft.exercises,
        // Scope dans la même étape compensatoire : pas de modèle partiel (P1-10).
        finalize:
          scope !== 'personal'
            ? (templateId) => setWorkoutTemplateScope(nhost, templateId, scope)
            : undefined,
      })
      return created
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['workout-templates'] })
    },
  })
}

export function exerciseToDraft(
  exercise: Exercise & { lineKey?: string },
  lineEquipment?: string | null,
): TemplateExerciseDraft {
  return {
    lineKey: exercise.lineKey ?? createLineKey(),
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    exerciseNameFr: exercise.name_fr ?? null,
    muscleGroup: exercise.muscle_group,
    secondaryMuscleGroups: exercise.secondary_muscle_groups ?? [],
    equipment: lineEquipment ?? defaultLineEquipment(exercise),
    trackingMode: exercise.tracking_mode ?? null,
    supersetId: null,
    emomGroupId: null,
    targetReps: null,
    targetWeightKg: null,
    defaultRestSeconds: DEFAULT_GLOBAL_REST_SECONDS,
    sets: [],
  }
}

export function exerciseToEmomDraft(
  exercise: Exercise & { lineKey?: string },
): TemplateExerciseDraft {
  return exerciseToDraft(exercise)
}

export {
  addExerciseToSuperset,
  cleanupSupersetAfterRemoval,
  nextSupersetId,
  removeExerciseFromSuperset,
} from '@/lib/workout/exercise-superset'

export function createTemplateSet(
  setIndex: number,
  defaultRestSeconds: number,
  inherited?: Pick<TemplateSetDraft, 'weightKg' | 'reps' | 'setType' | 'durationSeconds'>,
): TemplateSetDraft {
  return {
    setIndex,
    setType: inherited?.setType ?? 'normal',
    weightKg: inherited?.weightKg ?? null,
    reps: inherited?.reps ?? null,
    durationSeconds: inherited?.durationSeconds ?? null,
    restSeconds: defaultRestSeconds,
    usesGlobalRest: true,
  }
}

export function inheritSetValues(
  sets: TemplateSetDraft[],
): Pick<TemplateSetDraft, 'weightKg' | 'reps' | 'setType' | 'durationSeconds'> {
  const last = sets[sets.length - 1]
  if (last && (last.weightKg != null || last.reps != null || last.durationSeconds != null)) {
    return {
      weightKg: last.weightKg,
      reps: last.reps,
      durationSeconds: last.durationSeconds ?? null,
      setType: last.setType ?? 'normal',
    }
  }

  const firstWithValues = sets.find(
    (set) => set.weightKg != null || set.reps != null || set.durationSeconds != null,
  )
  if (firstWithValues) {
    return {
      weightKg: firstWithValues.weightKg,
      reps: firstWithValues.reps,
      durationSeconds: firstWithValues.durationSeconds ?? null,
      setType: firstWithValues.setType ?? 'normal',
    }
  }

  return { weightKg: null, reps: null, durationSeconds: null, setType: 'normal' }
}

export function reindexTemplateSets(sets: TemplateSetDraft[]): TemplateSetDraft[] {
  return sets.map((set, index) => ({ ...set, setIndex: index }))
}

function normalizeTemplateSetType(value: string | null | undefined): TemplateSetType {
  if (value === 'warmup' || value === 'failure') {
    return value
  }

  return 'normal'
}
