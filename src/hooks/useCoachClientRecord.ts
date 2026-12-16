import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { ClientIdentity } from '@/lib/coach/client-identity'
import type { ChargeKind, CoachClientCharge } from '@/lib/coach/client-billing'
import {
  DELETE_COACH_CLIENT_CHARGE,
  INSERT_COACH_CLIENT_CHARGE,
  LIST_COACH_CLIENT_CHARGES,
  UPDATE_COACH_CLIENT_CHARGE,
  UPDATE_COACH_CLIENT_IDENTITY,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Identité de la fiche client (prénom, nom, naissance, téléphone, email). */
export function useUpdateCoachClientIdentity() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, identity }: { id: string; identity: ClientIdentity }) => {
      const data = await graphqlRequest<{ update_coach_clients_by_pk: { id: string } | null }>(
        nhost,
        UPDATE_COACH_CLIENT_IDENTITY,
        { id, set: identity },
      )
      if (!data.update_coach_clients_by_pk) throw new Error('Fiche client introuvable.')
      return data.update_coach_clients_by_pk
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'clients'] })
    },
  })
}

const chargesKey = (coachClientId: string | null | undefined) => ['coach', 'charges', coachClientId]

export function useCoachClientCharges(coachClientId: string | null | undefined) {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: chargesKey(coachClientId),
    enabled: isAuthenticated && Boolean(coachClientId),
    queryFn: async () => {
      const data = await graphqlRequest<{ coach_client_charges: CoachClientCharge[] }>(
        nhost,
        LIST_COACH_CLIENT_CHARGES,
        { coachClientId },
      )
      return data.coach_client_charges
    },
  })
}

export type NewCharge = {
  coach_client_id: string
  label: string
  kind: ChargeKind
  amount_cents: number
  currency?: string
  due_date: string
  paid_at?: string | null
  payment_method?: string | null
  notes?: string | null
}

export function useAddCoachClientCharge() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (object: NewCharge) => {
      const data = await graphqlRequest<{ insert_coach_client_charges_one: CoachClientCharge }>(
        nhost,
        INSERT_COACH_CLIENT_CHARGE,
        { object },
      )
      return data.insert_coach_client_charges_one
    },
    onSuccess: async (charge) => {
      await queryClient.invalidateQueries({ queryKey: chargesKey(charge.coach_client_id) })
    },
  })
}

export function useUpdateCoachClientCharge() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, set }: { id: string; set: Partial<Omit<NewCharge, 'coach_client_id'>> }) => {
      const data = await graphqlRequest<{ update_coach_client_charges_by_pk: CoachClientCharge | null }>(
        nhost,
        UPDATE_COACH_CLIENT_CHARGE,
        { id, set },
      )
      if (!data.update_coach_client_charges_by_pk) throw new Error('Ligne de facturation introuvable.')
      return data.update_coach_client_charges_by_pk
    },
    onSuccess: async (charge) => {
      await queryClient.invalidateQueries({ queryKey: chargesKey(charge.coach_client_id) })
    },
  })
}

export function useDeleteCoachClientCharge(coachClientId: string | null | undefined) {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await graphqlRequest(nhost, DELETE_COACH_CLIENT_CHARGE, { id })
      return id
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: chargesKey(coachClientId) })
    },
  })
}
