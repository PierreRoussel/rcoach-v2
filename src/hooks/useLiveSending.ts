import { useEffect } from 'react'

import type { LiveConnectionManager } from '@/lib/group-class/live/connection'
import type { MediaKind } from '@/lib/group-class/live/types'

/** Envoie une piste tant qu'elle existe et que la personne y a droit. */
export function useLiveSending(
  manager: LiveConnectionManager | null,
  kind: MediaKind,
  track: MediaStreamTrack | null,
  allowed: boolean,
) {
  useEffect(() => {
    if (!manager) return
    if (track && allowed) manager.send(kind, track)
    else manager.stop(kind)
  }, [manager, kind, track, allowed])
}
