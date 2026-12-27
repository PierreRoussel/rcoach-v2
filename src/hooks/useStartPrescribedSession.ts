import { toast } from 'sonner'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

import {
  DEFAULT_GLOBAL_REST_SECONDS,
} from '@/hooks/useWorkoutTemplates'
import { snapshotToTemplateDraft } from '@/lib/coach/program-snapshot'
import { sessionTitle } from '@/lib/coach/program-builder'
import {
  GET_LAST_WORKOUT_FOR_TEMPLATE,
  type Program,
  type ProgramSession,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  prefillWithLastLoads,
  summarizePrescribedSets,
} from '@/lib/workout/prescription-deviation'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'
import { DEFAULT_EMOM_COUNTDOWN_SECONDS } from '@/lib/workout/emom-store'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { describeActionError } from '@/lib/ui/query-error'

export function useStartPrescribedSession() {
  const navigate = useNavigate()
  const { nhost, user } = useAuth()
  const startWorkoutFromTemplate = useActiveWorkoutStore(
    (state) => state.startWorkoutFromTemplate,
  )
  const [isStarting, setIsStarting] = useState(false)

  async function startPrescribedSession(
    program: Pick<Program, 'id' | 'name'>,
    session: ProgramSession,
  ) {
    if (!(await confirmReplaceActiveWorkout())) return
    setIsStarting(true)

    try {
      const snapshot = parseProgramTemplateSnapshot(session.template_snapshot)
      if (!snapshot) {
        throw new Error('Prescription invalide — snapshot manquant.')
      }

      const draft = snapshotToTemplateDraft(snapshot)
      const title = sessionTitle(
        {
          ...session,
          template_snapshot: snapshot,
        },
        snapshot.name,
      )

      const lines = templateExercisesToActive(draft.exercises, draft.sessionMode).map(
        (line, index) => ({
          ...line,
          prescribedSummary: summarizePrescribedSets(snapshot.exercises[index]?.sets ?? []) || null,
        }),
      )
      // Séance adaptée pour cette date : la charge prévue n'est jamais remplacée par la dernière réelle.
      const lastLoads = snapshot.adjusted ? [] : await loadLastLoads(snapshot.templateId)

      await startWorkoutFromTemplate(
        title,
        prefillWithLastLoads(lines, lastLoads),
        snapshot.defaultRestSeconds ?? DEFAULT_GLOBAL_REST_SECONDS,
        snapshot.templateId,
        {
          sessionMode: draft.sessionMode,
          coachProgramId: program.id,
          programSessionId: session.id,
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
    } catch (error) {
      toast.error(
        describeActionError(error, 'Impossible de démarrer la séance du coach.'),
      )
    } finally {
      setIsStarting(false)
    }
  }

  /** Dernières charges réelles sur ce modèle ; best-effort (hors ligne → prescription seule). */
  async function loadLastLoads(templateId: string) {
    if (!user?.id) return []
    try {
      const data = await graphqlRequest<{
        workouts: Array<{
          workout_exercises: Array<{
            exercise_id: string
            sets: Array<{ set_index: number; set_type: string | null; weight_kg: number | null }>
          }>
        }>
      }>(nhost, GET_LAST_WORKOUT_FOR_TEMPLATE, { userId: user.id, templateId })
      return (data.workouts[0]?.workout_exercises ?? []).map((line) => ({
        exerciseId: line.exercise_id,
        sets: line.sets
          .filter((set) => set.set_type !== 'warmup')
          .map((set) => ({ setIndex: set.set_index, weightKg: set.weight_kg })),
      }))
    } catch {
      return []
    }
  }

  return { startPrescribedSession, isStarting }
}