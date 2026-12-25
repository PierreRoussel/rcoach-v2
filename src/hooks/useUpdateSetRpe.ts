import { useMutation, useQueryClient } from '@tanstack/react-query'

import { UPDATE_SET_RPE } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Donne après coup l'effort d'une série déjà enregistrée. */
export function useUpdateSetRpe() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { id: string; rpe: number }) => {
      const data = await graphqlRequest<{ update_sets_by_pk: { id: string } | null }>(
        nhost,
        UPDATE_SET_RPE,
        input,
      )
      if (!data.update_sets_by_pk) {
        throw new Error('Série introuvable ou déjà supprimée.')
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workouts'] }),
  })
}
