import { useMemo } from 'react'

import { useNow } from '@/hooks/useNow'
import type { LiveSnapshot } from '@/hooks/useLiveRoom'
import { buildLiveSteps, liveMoment } from '@/lib/group-class/live/steps'

/** Étape et chrono, à l'heure du serveur. */
export function useLiveMoment(state: LiveSnapshot) {
  const now = useNow(250) + state.offset
  const steps = useMemo(() => buildLiveSteps(state.program), [state.program])
  return {
    now,
    steps,
    moment: liveMoment(steps, state.step, now),
    /** Secondes depuis le démarrage du cours. */
    elapsed: state.started_at ? Math.max(0, (now - Date.parse(state.started_at)) / 1000) : 0,
  }
}
