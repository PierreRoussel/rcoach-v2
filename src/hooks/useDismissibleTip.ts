import { useState } from 'react'

import { useAuth } from '@/lib/nhost/AuthProvider'
import { dismissTip, isTipDismissed, type TipId } from '@/lib/ui/dismissible-tip'

/** Conseil affiché une fois par compte jusqu'à « Compris ». */
export function useDismissibleTip(tipId: TipId) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [dismissedFor, setDismissedFor] = useState<string | null>(null)
  const visible = Boolean(userId) && dismissedFor !== userId && !isTipDismissed(tipId, userId)

  function dismiss() {
    dismissTip(tipId, userId)
    setDismissedFor(userId)
  }

  return { visible, dismiss }
}
