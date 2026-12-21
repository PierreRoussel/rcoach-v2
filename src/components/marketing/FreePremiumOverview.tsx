import { Link } from '@tanstack/react-router'

import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { Button } from '@/components/ui/button'
import { FREE_PLAN, PREMIUM_PLAN, trialLabel } from '@/lib/subscription/plans'
import { cn } from '@/lib/utils'

type FreePremiumOverviewProps = {
  className?: string
  showCta?: boolean
}

export function FreePremiumOverview({ className, showCta = true }: FreePremiumOverviewProps) {
  return (
    <section className={cn('bg-surface py-16 md:py-24', className)}>
      <div className="mx-auto max-w-6xl px-5">
        <MarketingReveal variant="up">
          <MarketingSectionHeader
            eyebrow="Tarifs"
            title="Commencez gratuit. Passez Premium si ça devient sérieux."
            description={`Pas de carte pour créer un compte. Premium quand vous voulez l’historique long et les stats, avec un ${trialLabel().toLowerCase()}.`}
            align="center"
            className="mb-12"
          />
        </MarketingReveal>

        <div className="grid gap-5 md:grid-cols-2">
          <MarketingReveal variant="left" delayMs={40}>
            <div className="flex h-full flex-col rounded-[20px] bg-surface2 p-6 md:p-8">
              <p className="font-display text-2xl font-bold text-foreground">{FREE_PLAN.name}</p>
              <p className="mt-2 text-base text-text2">{FREE_PLAN.description}</p>
              <ul className="mb-8 mt-6 space-y-2.5 text-base text-foreground">
                {FREE_PLAN.features.map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <span
                      className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-accent"
                      aria-hidden
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {showCta ? (
                <Button variant="soft" className="mt-auto w-full bg-surface" asChild>
                  <Link to="/auth/register">Créer un compte gratuit</Link>
                </Button>
              ) : null}
            </div>
          </MarketingReveal>

          <MarketingReveal variant="right" delayMs={120}>
            {/* Thème Obsidienne scopé : Premium reste la carte sombre, comme sur /tarifs. */}
            <div
              data-theme="sports-candy"
              className="dark flex h-full flex-col rounded-[20px] bg-bg p-6 text-foreground md:p-8 dark:ring-[1.5px] dark:ring-brand-accent"
            >
              <p className="font-display text-2xl font-bold text-brand-accent">{PREMIUM_PLAN.name}</p>
              <p className="mt-2 text-base text-text2">{PREMIUM_PLAN.description}</p>
              <ul className="mb-8 mt-6 space-y-2.5 text-base text-foreground">
                {PREMIUM_PLAN.features.map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <span
                      className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-accent"
                      aria-hidden
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {showCta ? (
                <Button variant="pill" className="mt-auto w-full" asChild>
                  <Link to="/tarifs">Voir les prix Premium</Link>
                </Button>
              ) : null}
            </div>
          </MarketingReveal>
        </div>
      </div>
    </section>
  )
}
