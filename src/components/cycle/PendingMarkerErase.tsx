import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { eraseWorkoutMarkers } from '@/lib/cycle/actions'
import { setPrivate, usePrivateStore } from '@/lib/cycle/private-store'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** « Tout effacer » demandé hors ligne : les mentions en ligne partent au retour du réseau. */
export function PendingMarkerErase() {
  const { nhost, user } = useAuth()
  const userId = user?.id
  const queryClient = useQueryClient()
  const pending = usePrivateStore((state) => state.eraseMarkersPending)

  useEffect(() => {
    if (!pending || !userId) return
    const run = async () => {
      if (await eraseWorkoutMarkers(nhost, queryClient, userId)) await setPrivate({ eraseMarkersPending: false })
    }
    void run()
    const onOnline = () => void run()
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [pending, userId, nhost, queryClient])

  return null
}
