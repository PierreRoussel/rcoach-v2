import { useMutation, useQuery } from '@tanstack/react-query'

import {
  fetchMyCoachSubscription,
  hasManageableCoachPro,
  isCoachProCheckoutEnabled,
  openCoachProCheckout,
  openCoachProPortal,
} from '@/lib/billing/coach-pro'
import type { BillingPeriod } from '@/lib/billing/product-ids'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Après paiement, le webhook peut arriver quelques secondes plus tard : on relit la ligne. */
export function useMyCoachSubscription(enabled: boolean, awaitingPayment = false) {
  const { nhost, isAuthenticated, user } = useAuth()
  return useQuery({
    queryKey: ['coach', 'subscription', user?.id],
    enabled: enabled && isCoachProCheckoutEnabled() && isAuthenticated && Boolean(user?.id),
    queryFn: () => fetchMyCoachSubscription(nhost, user!.id),
    refetchInterval: (query) =>
      awaitingPayment && !hasManageableCoachPro(query.state.data) && query.state.dataUpdateCount < 20
        ? 3_000
        : false,
  })
}

export function useCoachProCheckout() {
  const { nhost } = useAuth()
  return useMutation({
    mutationFn: (period: BillingPeriod) => openCoachProCheckout(nhost, period),
  })
}

export function useCoachProPortal() {
  const { nhost } = useAuth()
  return useMutation({ mutationFn: () => openCoachProPortal(nhost) })
}
