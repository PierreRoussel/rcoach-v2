import { useEffect } from 'react'

import { defaultAccentId, isPremiumAccent } from '@/design-system/accents'
import { useTheme } from '@/design-system/theme-provider'
import { useEntitlement } from '@/hooks/useSubscription'

/** Remet Champagne si l’accent Premium n’est plus autorisé. */
export function AccentEntitlementGuard() {
  const { accentId, setAccentId } = useTheme()
  const { entitled: hasPremiumThemes, isLoading } = useEntitlement('premium_themes')

  useEffect(() => {
    if (isLoading) {
      return
    }

    if (!hasPremiumThemes && isPremiumAccent(accentId)) {
      setAccentId(defaultAccentId)
    }
  }, [accentId, hasPremiumThemes, isLoading, setAccentId])

  return null
}
