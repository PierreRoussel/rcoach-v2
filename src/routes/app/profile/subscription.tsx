import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { z } from 'zod'

import { CancelSubscriptionFlow } from '@/components/subscription/CancelSubscriptionFlow'
import { PremiumCelebrationOverlay } from '@/components/subscription/PremiumCelebrationOverlay'
import { TrialUpgradeCard } from '@/components/subscription/TrialUpgradeCard'
import { LegalLinksRow } from '@/components/legal/LegalLinksRow'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { PageHeader, Pill } from '@/design-system'
import {
  useCancelSubscription,
  useOpenSubscriptionManagement,
  usePurchasePremium,
  useStartPremiumTrial,
  useSubscription,
  useSubscriptionSummary,
} from '@/hooks/useSubscription'
import { isBillingAvailable } from '@/lib/billing/billing-channel'
import { subscriptionDisplayStatus } from '@/lib/subscription/subscription-labels'
import type { BillingPeriod } from '@/lib/subscription/plans'

const subscriptionSearchSchema = z.object({
  intent: z.enum(['upgrade']).optional(),
  billingPeriod: z.enum(['monthly', 'annual']).optional(),
  checkout: z.enum(['success', 'canceled']).optional(),
})

export const Route = createFileRoute('/app/profile/subscription')({
  validateSearch: subscriptionSearchSchema,
  component: SubscriptionManagementPage,
})

function SubscriptionManagementPage() {
  const navigate = useNavigate({ from: Route.fullPath })
  const { intent, billingPeriod: searchBillingPeriod, checkout } = Route.useSearch()
  const {
    subscription,
    status,
    billingPeriod,
    provider,
    isPremium,
    isPastDue,
    isBillingManaged,
    currentPeriodEnd,
  } = useSubscriptionSummary()
  const subscriptionQuery = useSubscription()
  const purchasePremium = usePurchasePremium()
  const startTrial = useStartPremiumTrial()
  const cancelSubscription = useCancelSubscription()
  const openManagement = useOpenSubscriptionManagement()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [celebrationDismissed, setCelebrationDismissed] = useState(false)
  const [upgradeBillingPeriod, setUpgradeBillingPeriod] = useState<BillingPeriod>(
    searchBillingPeriod ?? billingPeriod ?? 'annual',
  )
  const showCelebration = checkout === 'success' && !celebrationDismissed

  const display = subscription
    ? subscriptionDisplayStatus(subscription)
    : {
        tierLabel: 'Gratuit',
        statusLabel: 'Actif',
        billingLabel: null,
        periodContext: null,
      }

  const renewalLabel = currentPeriodEnd
    ? format(new Date(currentPeriodEnd), 'd MMMM yyyy', { locale: fr })
    : '—'

  const isTrialing = status === 'trialing'
  const showUpgradeIntent = intent === 'upgrade' && isTrialing
  const billingReady = isBillingAvailable()

  useEffect(() => {
    if (checkout !== 'success') {
      return
    }

    void subscriptionQuery.refetch()
  }, [checkout, subscriptionQuery])

  useEffect(() => {
    if (checkout !== 'success' || isPremium) {
      return
    }

    // Webhook may lag a second — keep polling briefly until Premium is on.
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      void subscriptionQuery.refetch()
      if (Date.now() - startedAt > 12_000) {
        window.clearInterval(timer)
      }
    }, 1500)

    return () => window.clearInterval(timer)
  }, [checkout, isPremium, subscriptionQuery])

  function dismissCelebration() {
    setCelebrationDismissed(true)
    void navigate({
      search: (prev) => ({
        ...prev,
        checkout: undefined,
      }),
      replace: true,
    })
  }

  async function handleConvertTrialToPaid() {
    setMessage(null)
    try {
      await purchasePremium.mutateAsync({ billingPeriod: upgradeBillingPeriod })
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Impossible d’activer l’abonnement.',
      )
    }
  }

  async function handleCancelTrial() {
    setMessage(null)
    try {
      await cancelSubscription.mutateAsync()
      setMessage('Essai annulé. Vous êtes repassé au plan Gratuit.')
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Impossible d’annuler l’essai.',
      )
    }
  }

  async function handleUpdatePayment() {
    setMessage(null)
    if (provider !== 'play' && provider !== 'stripe' && provider !== 'apple') {
      setMessage('Aucun moyen de paiement associé à ce compte.')
      return
    }

    try {
      await openManagement.mutateAsync(provider)
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Impossible d’ouvrir la gestion du paiement.',
      )
    }
  }

  async function handleDevStartTrial() {
    setMessage(null)
    try {
      await startTrial.mutateAsync({ billingPeriod: upgradeBillingPeriod })
      setMessage('Essai gratuit démarré.')
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Impossible de démarrer l’essai.',
      )
    }
  }

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-start gap-3">
        <Button
          variant="soft"
          size="icon"
          className="shrink-0"
          asChild
        >
          <Link to="/app/profile" aria-label="Retour au profil">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        </Button>
        <PageHeader
          title="Mon abonnement"
          description="Consultez votre offre, votre renouvellement et gérez votre abonnement."
        />
      </div>

      {message ? <FeedbackMessage variant="success">{message}</FeedbackMessage> : null}

      {isPastDue ? (
        <Card>
          <CardContent className="space-y-3 p-5">
            <Pill tone="accent">Paiement en attente</Pill>
            <p className="text-sm text-text2">
              Votre dernier paiement n’a pas abouti. Mettez à jour votre moyen de paiement pour
              conserver l’accès Premium.
            </p>
            <Button
              variant="pill"
              disabled={!isBillingManaged || openManagement.isPending}
              onClick={() => void handleUpdatePayment()}
            >
              {openManagement.isPending ? 'Ouverture...' : 'Mettre à jour le paiement'}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {showUpgradeIntent || isTrialing ? (
        currentPeriodEnd ? (
          <TrialUpgradeCard
            periodEnd={currentPeriodEnd}
            billingPeriod={upgradeBillingPeriod}
            onBillingPeriodChange={setUpgradeBillingPeriod}
            onSubscribe={() => void handleConvertTrialToPaid()}
            onCancelTrial={() => void handleCancelTrial()}
            isSubscribePending={purchasePremium.isPending}
            isCancelPending={cancelSubscription.isPending}
            billingReady={billingReady}
          />
        ) : null
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Offre actuelle</CardTitle>
          <CardDescription className="text-sm">Votre plan et votre statut de facturation.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={isPremium ? 'solid-primary' : 'default'}>{display.tierLabel}</Pill>
            <Pill tone={isPastDue ? 'accent' : 'default'}>{display.statusLabel}</Pill>
            {display.billingLabel ? (
              <Pill tone="default">{display.billingLabel}</Pill>
            ) : null}
            {provider !== 'none' ? (
              <Pill tone="default">
                {provider === 'play'
                  ? 'Google Play'
                  : provider === 'stripe'
                    ? 'Stripe'
                    : provider === 'apple'
                      ? 'App Store'
                      : provider}
              </Pill>
            ) : null}
          </div>
          <p className="text-sm text-text2">
            {display.periodContext ??
              (isPremium
                ? `Renouvellement prévu le ${renewalLabel}.`
                : 'Passez en Premium pour débloquer toutes les fonctionnalités.')}
          </p>
          {!isPremium ? (
            <Button variant="pill" asChild>
              <Link to="/app/premium">Voir les offres Premium</Link>
            </Button>
          ) : isTrialing ? null : (
            <div className="flex flex-col gap-2">
              {isBillingManaged ? (
                <Button
                  type="button"
                  variant="soft"
                  className="flex-1"
                  disabled={openManagement.isPending}
                  onClick={() => void handleUpdatePayment()}
                >
                  Gérer le paiement
                </Button>
              ) : (
                <Button variant="soft" className="flex-1" asChild>
                  <Link to="/app/premium">Changer d’offre</Link>
                </Button>
              )}
              <Button
                type="button"
                variant="soft"
                className="flex-1 text-destructive"
                onClick={() => setCancelOpen(true)}
              >
                {isBillingManaged ? 'Résilier via le store' : 'Résilier'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {import.meta.env.DEV ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Outils développeur</CardTitle>
            <CardDescription className="text-sm">
              Paiements via Google Play (Android), App Store (iOS) ou Stripe (PWA). Essai gratuit pour tester Premium.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              type="button"
              variant="soft"
              disabled={startTrial.isPending}
              onClick={() => void handleDevStartTrial()}
            >
              Démarrer un essai gratuit (7 jours)
            </Button>
            {subscription?.id ? (
              <p className="text-xs text-text2">ID abonnement : {subscription.id}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <LegalLinksRow includeCgv className="justify-start px-1" />

      <CancelSubscriptionFlow open={cancelOpen} onOpenChange={setCancelOpen} />

      <PremiumCelebrationOverlay
        open={showCelebration}
        variant={isTrialing ? 'trial' : 'paid'}
        onClose={dismissCelebration}
      />
    </div>
  )
}
