import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { useCoachProCheckout, useCoachProPortal, useMyCoachSubscription } from '@/hooks/useCoachPro'
import { hasManageableCoachPro } from '@/lib/billing/coach-pro'
import type { BillingPeriod } from '@/lib/billing/product-ids'
import { describeActionError } from '@/lib/ui/query-error'

/** Carte Pro d'un coach connecté : s'abonner, ou gérer l'abonnement en cours. */
export function CoachProCheckoutCta({
  period,
  className,
}: {
  period: BillingPeriod
  className?: string
}) {
  const [returned] = useState(
    () => new URLSearchParams(window.location.search).get('coachCheckout') === 'success',
  )
  const query = useMyCoachSubscription(true, returned)
  const checkout = useCoachProCheckout()
  const portal = useCoachProPortal()
  const subscribed = hasManageableCoachPro(query.data)
  const confirming = returned && !subscribed
  const error = checkout.error ?? portal.error ?? query.error
  const pending = checkout.isPending || portal.isPending || query.isLoading

  let label = 'Passer Pro par carte bancaire'
  if (checkout.isPending || portal.isPending) label = 'Redirection…'
  else if (confirming) label = 'Paiement reçu, activation en cours…'
  else if (subscribed) label = 'Gérer mon abonnement Pro'

  return (
    <div>
      <Button
        variant="tonal"
        className={className}
        disabled={pending || confirming || Boolean(query.error)}
        onClick={() => (subscribed ? portal.mutate() : checkout.mutate(period))}
      >
        {label}
      </Button>
      {error ? (
        <p role="alert" className="mt-3 text-sm">
          {describeActionError(error, 'Paiement indisponible pour le moment. Réessayez.')}
        </p>
      ) : query.data?.status === 'past_due' ? (
        <p className="mt-3 text-sm">Dernier paiement refusé : mettez votre carte à jour.</p>
      ) : null}
    </div>
  )
}
