import { Link } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import { FREE_PLAN, PREMIUM_PLAN } from '@/lib/subscription/plans'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { cn } from '@/lib/utils'

type FreePremiumOverviewProps = {
  className?: string
  showCta?: boolean
}

export function FreePremiumOverview({ className, showCta = true }: FreePremiumOverviewProps) {
  return (
    <section className={cn('bg-surface2/60 py-12', className)}>
      <div className="mx-auto max-w-6xl px-5">
        <MarketingSectionHeader
          eyebrow="Formules"
          title="Gratuit pour s’entraîner, Premium pour creuser"
          description="Les bases sans carte bancaire. Premium pour l’historique illimité, les stats et le suivi nutrition plus poussé."
          align="center"
          className="mb-10"
        />

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-[20px] bg-surface p-6 md:p-8">
            <p className="font-display text-2xl font-bold text-foreground">{FREE_PLAN.name}</p>
            <p className="mt-2 text-sm text-text2">{FREE_PLAN.description}</p>
            <ul className="mt-6 space-y-2.5 text-sm text-foreground">
              {FREE_PLAN.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-accent" aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            {showCta ? (
              <Button variant="soft" className="mt-6 w-full" asChild>
                <Link to="/auth/register">Créer un compte gratuit</Link>
              </Button>
            ) : null}
          </div>

          <div className="rounded-[20px] bg-surface p-6 ring-[1.5px] ring-brand-accent md:p-8">
            <p className="font-display text-2xl font-bold text-brand-accent">{PREMIUM_PLAN.name}</p>
            <p className="mt-2 text-sm text-text2">{PREMIUM_PLAN.description}</p>
            <ul className="mt-6 space-y-2.5 text-sm text-foreground">
              {PREMIUM_PLAN.features.map((feature) => (
                <li key={feature} className="flex gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-accent" aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            {showCta ? (
              <Button variant="pill" className="mt-6 w-full" asChild>
                <Link to="/tarifs">Voir les tarifs Premium</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
