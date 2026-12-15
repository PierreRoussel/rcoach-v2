import { useEffect } from 'react'

import type { AccentId } from '@/design-system/accents'
import { useTheme } from '@/design-system/theme-provider'

/**
 * Impose un accent tant que le composant est monté (restaure l'accent
 * utilisateur au démontage). Le mode clair/sombre reste celui de l'utilisateur.
 */
export function useForcedAccent(accentId: AccentId) {
  const { setForcedAccentId } = useTheme()

  useEffect(() => {
    setForcedAccentId(accentId)
    return () => setForcedAccentId(null)
  }, [accentId, setForcedAccentId])
}
