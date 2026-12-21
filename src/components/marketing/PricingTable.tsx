import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { PRICING_REASSURANCE } from '@/content/marketing/pages'
import {
  FREE_PLAN,
  PREMIUM_PLAN,
  annualSavingsPercent,
  priceForPeriod,
  trialLabel,
  type BillingPeriod,
} from '@/lib/subscription/plans'
import { cn } from '@/lib/utils'

const PERIODS: Array<{ id: BillingPeriod; label: string }> = [
  { id: 'monthly', label: 'Mensuel' },
  { id: 'annual', label: 'Annuel' },
]

function PlanFeatures({ features }: { features: readonly string[] }) {
  return (
    <ul className="mt-6 space-y-3 text-base text-foreground">
      {features.map((feature) => (
        <li key={feature} className="flex gap-3">
          <Check className="mt-1 size-4 shrink-0 text-brand-accent" strokeWidth={2.5} aria-hidden />
          <span>{feature}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Cartes de prix des tarifs : Gratuit en tonal, Premium sur la surface Obsidienne
 * (thème sombre scopé à la carte) avec le CTA champagne. Annuel affiché par défaut.
 */
export function PricingTable() {
  const [period, setPeriod] = useState<BillingPeriod>('annual')
  const premium = priceForPeriod(PREMIUM_PLAN, period)
  const annualSavings = annualSavingsPercent(PREMIUM_PLAN)

  return (
    <section className="mx-auto max-w-5xl px-5 pb-16" aria-label="Offres et prix">
      <div className="flex justify-center">
        <div
          role="group"
          aria-label="Période de facturation"
          className="inline-flex rounded-full bg-surface2 p-1"
          data-testid="pricing-period"
        >
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={period === item.id}
              onClick={() => setPeriod(item.id)}
              className={cn(
                'min-h-11 rounded-full px-5 text-base font-semibold transition-colors',
                period === item.id ? 'bg-surface text-foreground' : 'text-text2',
              )}
            >
              {item.label}
              {item.id === 'annual' ? (
                <span className="ml-1.5 font-bold text-sage">−{annualSavings} %</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid items-stretch gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
        <article className="flex flex-col rounded-[20px] bg-surface2 p-6 md:p-8" data-testid="plan-free">
          <h2 className="text-xl font-bold text-foreground">{FREE_PLAN.name}</h2>
          <p className="mt-1 text-base text-text2">{FREE_PLAN.description}</p>
          <p className="mt-5 text-4xl font-bold tabular-nums text-foreground">0 €</p>
          <p className="mt-1 text-base text-text2">Sans carte bancaire, sans limite de durée</p>
          <PlanFeatures features={FREE_PLAN.features.slice(0, 5)} />
          <div className="mt-auto pt-8">
            {/* Tonal sur carte tonale : le bouton prend la surface pour rester lisible. */}
            <Button variant="soft" size="lg" className="w-full bg-surface" asChild>
              <Link to="/auth/register">Créer mon compte gratuit</Link>
            </Button>
          </div>
        </article>

        {/* Thème Obsidienne appliqué à la carte : jetons sombres, quel que soit le mode du site. */}
        <article
          data-theme="sports-candy"
          className="dark flex flex-col rounded-[20px] bg-bg p-6 text-foreground md:p-8 dark:ring-[1.5px] dark:ring-brand-accent"
          data-testid="plan-premium"
        >
          <h2 className="text-xl font-bold text-brand-accent">{PREMIUM_PLAN.name}</h2>
          <p className="mt-1 text-base text-text2">{PREMIUM_PLAN.description}</p>
          <p className="mt-5 text-4xl font-bold tabular-nums" data-testid="premium-price">
            {premium.price}
            <span className="ml-1 text-base font-semibold text-text2">{premium.unit}</span>
          </p>
          <p className="mt-1 text-base text-text2" data-testid="premium-billing">
            {premium.billing}
          </p>
          <PlanFeatures features={PREMIUM_PLAN.features.slice(0, 7)} />
          <div className="mt-auto pt-8">
            <Button variant="pill" size="lg" className="w-full" asChild>
              <Link to="/auth/register">Commencer l’essai gratuit</Link>
            </Button>
            <p className="mt-3 text-center text-sm text-text2">
              {trialLabel()}, sans carte bancaire
            </p>
          </div>
        </article>
      </div>

      <ul
        className="mt-8 flex flex-col items-center gap-x-8 gap-y-2 text-sm text-text2 sm:flex-row sm:flex-wrap sm:justify-center"
        data-testid="pricing-reassurance"
      >
        {PRICING_REASSURANCE.map((item) => (
          <li key={item} className="flex items-center gap-2">
            <Check className="size-4 shrink-0 text-sage" strokeWidth={2.5} aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}
