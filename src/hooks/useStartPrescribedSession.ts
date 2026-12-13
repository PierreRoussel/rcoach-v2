import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

import {
  DEFAULT_GLOBAL_REST_SECONDS,
} from '@/hooks/useWorkoutTemplates'
import { snapshotToTemplateDraft } from '@/lib/coach/program-snapshot'
import { sessionTitle } from '@/lib/coach/program-builder'
import type { Program, ProgramSession } from '@/lib/graphql/operations'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'
import { DEFAULT_EMOM_COUNTDOWN_SECONDS } from '@/lib/workout/emom-store'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'

export function useStartPrescribedSession() {
  const navigate = useNavigate()
  const startWorkoutFromTemplate = useActiveWorkoutStore(
    (state) => state.startWorkoutFromTemplate,
  )
  const [isStarting, setIsStarting] = useState(false)

  async function startPrescribedSession(
    program: Pick<Program, 'id' | 'name'>,
    session: ProgramSession,
  ) {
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

      await startWorkoutFromTemplate(
        title,
        templateExercisesToActive(draft.exercises, draft.sessionMode),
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
    } finally {
      setIsStarting(false)
    }
  }

  return { startPrescribedSession, isStarting }
}