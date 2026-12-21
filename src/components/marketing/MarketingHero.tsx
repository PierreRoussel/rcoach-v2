import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { DemoLogSet } from '@/components/marketing/demo/DemoLogSet'
import { MarketingDevice } from '@/components/marketing/MarketingDevice'
import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { PlayStoreLink } from '@/components/marketing/PlayStoreLink'
import { Button } from '@/components/ui/button'
import { BrandLogo } from '@/design-system'
import { cn } from '@/lib/utils'

type MarketingHeroProps = {
  eyebrow?: string
  badge?: string
  headline: string
  headlineHighlight?: string
  headlineAfter?: string
  description: string
  ctaLabel?: string
  ctaTo?: string
  secondaryCtaLabel?: string
  secondaryCtaTo?: string
  /** Overrides label/to when the CTA target depends on auth (e.g. cockpit). */
  secondaryCtaSlot?: React.ReactNode
  variant?: 'split' | 'centered' | 'product'
  showMockups?: boolean
  showPlayStore?: boolean
  className?: string
}

function HeroHeadline({
  headline,
  headlineHighlight,
  headlineAfter,
}: {
  headline: string
  headlineHighlight?: string
  headlineAfter?: string
}) {
  if (!headlineHighlight) {
    return <>{headline}</>
  }
  return (
    <>
      {headline}
      <span className="text-brand-accent">{headlineHighlight}</span>
      {headlineAfter}
    </>
  )
}

export function MarketingHero({
  eyebrow,
  badge,
  headline,
  headlineHighlight,
  headlineAfter,
  description,
  ctaLabel = 'Commencer gratuitement',
  ctaTo = '/auth/register',
  secondaryCtaLabel,
  secondaryCtaTo = '/fonctionnalites',
  secondaryCtaSlot,
  variant = 'split',
  showPlayStore = false,
  className,
}: MarketingHeroProps) {
  const label = badge ?? eyebrow

  if (variant === 'product') {
    return (
      <section className={cn('relative bg-bg', className)}>
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:gap-16 md:py-24">
          <div className="min-w-0">
            <MarketingReveal immediate variant="fade" delayMs={0}>
              <BrandLogo imageClassName="size-12 rounded-2xl md:size-14" />
            </MarketingReveal>
            {label ? (
              <MarketingReveal immediate variant="up" delayMs={60}>
                <p className="mt-6 text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
                  {label}
                </p>
              </MarketingReveal>
            ) : null}
            <MarketingReveal immediate variant="up" delayMs={120}>
              <h1 className="mt-3 font-display text-[2rem] font-bold leading-[1.12] tracking-tight text-foreground md:text-5xl">
                <HeroHeadline
                  headline={headline}
                  headlineHighlight={headlineHighlight}
                  headlineAfter={headlineAfter}
                />
              </h1>
            </MarketingReveal>
            <MarketingReveal immediate variant="up" delayMs={200}>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-text2 md:text-lg">
                {description}
              </p>
            </MarketingReveal>
            <MarketingReveal immediate variant="up" delayMs={280}>
              <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  variant="pill"
                  size="lg"
                  className="h-14 w-full shrink-0 px-7 sm:w-auto"
                  asChild
                >
                  <Link to={ctaTo}>{ctaLabel}</Link>
                </Button>
                <PlayStoreLink size="lg" className="w-full shrink-0 sm:w-auto" />
              </div>
              <p className="mt-3 text-sm text-text3">
                Gratuit pour démarrer · Sans carte · Même compte web & Android
              </p>
              <p className="mt-2 text-sm font-semibold text-brand-accent">
                Essayez l’aperçu : terminez la séance pour voir vos records
              </p>
            </MarketingReveal>
          </div>

          <MarketingReveal
            immediate
            variant="right"
            delayMs={180}
            className="relative mx-auto w-full max-w-[280px] md:max-w-[320px]"
          >
            <MarketingDevice pose="hero" interactiveTilt label="Démo séance active RCoach">
              <DemoLogSet />
            </MarketingDevice>
          </MarketingReveal>
        </div>
      </section>
    )
  }

  if (variant === 'centered') {
    return (
      <section className={cn('relative bg-bg', className)}>
        <div className="relative mx-auto max-w-3xl px-5 py-16 text-center md:py-24">
          {label ? (
            <MarketingReveal immediate variant="up">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
                {label}
              </p>
            </MarketingReveal>
          ) : null}
          <MarketingReveal immediate variant="up" delayMs={80}>
            <h1 className="mt-4 font-display text-4xl font-bold leading-[1.1] tracking-tight text-foreground md:text-5xl">
              <HeroHeadline
                headline={headline}
                headlineHighlight={headlineHighlight}
                headlineAfter={headlineAfter}
              />
            </h1>
          </MarketingReveal>
          <MarketingReveal immediate variant="up" delayMs={140}>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-text2 md:text-lg">
              {description}
            </p>
          </MarketingReveal>
          <MarketingReveal immediate variant="up" delayMs={220}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="pill"
                size="lg"
                className="h-14 w-full shrink-0 px-6 sm:w-auto"
                asChild
              >
                <Link to={ctaTo}>{ctaLabel}</Link>
              </Button>
              {showPlayStore ? (
                <PlayStoreLink size="lg" className="w-full shrink-0 sm:w-auto" />
              ) : null}
              {secondaryCtaSlot ??
                (secondaryCtaLabel ? (
                  <Button
                    variant="soft"
                    size="lg"
                    className="h-14 w-full shrink-0 px-5 sm:w-auto"
                    asChild
                  >
                    <Link to={secondaryCtaTo}>
                      {secondaryCtaLabel}
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </Button>
                ) : null)}
            </div>
          </MarketingReveal>
        </div>
      </section>
    )
  }

  return (
    <section className={cn('relative bg-bg', className)}>
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-2 md:items-center md:py-24">
        <div>
          {label ? (
            <MarketingReveal immediate variant="up">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
                {label}
              </p>
            </MarketingReveal>
          ) : null}
          <MarketingReveal immediate variant="up" delayMs={80}>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-foreground md:text-5xl">
              {headline}
            </h1>
          </MarketingReveal>
          <MarketingReveal immediate variant="up" delayMs={140}>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-text2 md:text-lg">
              {description}
            </p>
          </MarketingReveal>
          <MarketingReveal immediate variant="up" delayMs={220}>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                variant="pill"
                size="lg"
                className="h-14 w-full shrink-0 px-6 sm:w-auto"
                asChild
              >
                <Link to={ctaTo}>{ctaLabel}</Link>
              </Button>
              {showPlayStore ? (
                <PlayStoreLink size="lg" className="w-full shrink-0 sm:w-auto" />
              ) : null}
            </div>
          </MarketingReveal>
        </div>
      </div>
    </section>
  )
}
