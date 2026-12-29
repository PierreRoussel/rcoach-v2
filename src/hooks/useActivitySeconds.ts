import { useEffect, useState } from 'react'

import { activeSeconds, activityStatus } from '@/lib/activity/session'
import type { ActivityDraft } from '@/lib/activity/types'

/** Temps actif rafraîchi pendant la séance ; juste dès le retour de l'app au premier plan. */
export function useActivitySeconds(draft: ActivityDraft | null): number {
  const [now, setNow] = useState(() => Date.now())
  const running = draft !== null && activityStatus(draft.events) === 'running'

  useEffect(() => {
    if (!running) return
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 500)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [running])

  if (!draft) return 0
  // Un repère peut être plus récent que le dernier battement.
  return activeSeconds(draft.events, Math.max(now, draft.events.at(-1)?.at ?? now))
}
