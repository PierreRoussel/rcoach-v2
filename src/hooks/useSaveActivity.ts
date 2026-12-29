import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'

import { saveActivity } from '@/lib/activity/save'
import type { WorkoutDraftForSync } from '@/lib/graphql/sync-queue'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Enregistre une séance (en ligne ou dans la file hors ligne) puis ouvre son récap. */
export function useSaveActivity(onStored?: () => Promise<void>) {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    networkMode: 'always',
    mutationFn: (payload: WorkoutDraftForSync) => saveActivity(nhost, payload),
    onSuccess: async (workoutId) => {
      await onStored?.()
      void queryClient.invalidateQueries({ queryKey: ['workouts'] })
      if (workoutId) {
        await navigate({ to: '/app/workouts/$workoutId', params: { workoutId }, replace: true })
      } else {
        toast('Séance gardée sur ton téléphone', {
          description: 'Elle s’enregistrera au retour du réseau.',
        })
        await navigate({ to: '/app/sessions', search: { tab: 'history' }, replace: true })
      }
    },
  })
}
