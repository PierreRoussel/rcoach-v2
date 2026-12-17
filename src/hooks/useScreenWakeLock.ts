import { useEffect } from 'react'

import { holdScreenWakeLock } from '@/lib/device/screen-wake-lock'

/** Garde l'écran allumé tant que `enabled` (ex. séance en cours). */
export function useScreenWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) {
      return
    }
    return holdScreenWakeLock()
  }, [enabled])
}
