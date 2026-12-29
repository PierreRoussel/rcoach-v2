import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'

import { DEFAULT_GLOBAL_REST_SECONDS } from '@/hooks/useWorkoutTemplates'
import { snapshotToTemplateDraft } from '@/lib/coach/program-snapshot'
import type { MyBooking } from '@/lib/group-class/types'
import { describeActionError } from '@/lib/ui/query-error'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { DEFAULT_EMOM_COUNTDOWN_SECONDS } from '@/lib/workout/emom-store'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'

/** Lance le contenu du cours dans le suivi habituel ; cette séance remplacera l'automatique. */
export function useStartGroupClassWorkout() {
  const navigate = useNavigate()
  const startWorkoutFromTemplate = useActiveWorkoutStore((state) => state.startWorkoutFromTemplate)
  const [isStarting, setIsStarting] = useState(false)

  async function start(booking: MyBooking) {
    const snapshot = booking.content_snapshot
    if (!snapshot || !(await confirmReplaceActiveWorkout())) return
    setIsStarting(true)
    try {
      const draft = snapshotToTemplateDraft(snapshot)
      await startWorkoutFromTemplate(
        booking.title,
        templateExercisesToActive(draft.exercises, draft.sessionMode),
        snapshot.defaultRestSeconds ?? DEFAULT_GLOBAL_REST_SECONDS,
        // Le modèle appartient au coach : le participant ne le lit pas.
        null,
        {
          sessionMode: draft.sessionMode,
          groupClassSessionId: booking.id,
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
      toast.error(describeActionError(error, 'La séance n’a pas pu démarrer. Réessaie.'))
    } finally {
      setIsStarting(false)
    }
  }

  return { start, isStarting }
}
