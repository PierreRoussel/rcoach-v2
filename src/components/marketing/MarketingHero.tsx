import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { DemoLogSet } from '@/components/marketing/demo/DemoLogSet'
import { MarketingDevice } from '@/components/marketing/MarketingDevice'
import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { PlayStoreLink } from '@/components/marketing/PlayStoreLink'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/design-system'
import { MARKETING_PHONE_SHOTS, marketingPhoneShotSrc } from '@/lib/seo/site'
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
  /** Bandeau de preuve sociale sous les CTA (variante `product`). */
  socialProof?: React.ReactNode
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

/**
 * Deux écrans de l'app dès l'arrivée : séance active (démo interactive) devant,
 * journal nutrition (capture réelle) derrière. Sur mobile, le haut de la séance
 * dépasse au-dessus du pli.
 */
function HeroScreens() {
  const { colorMode } = useTheme()
  const dietShot = MARKETING_PHONE_SHOTS[3]

  return (
    <div className="relative mx-auto w-full max-w-[420px] pr-[28%] md:max-w-[470px] md:pr-[38%]" data-testid="hero-screens">
      <div className="relative z-10">
        <MarketingDevice pose="flat" label="Démo séance active RCoach">
          <DemoLogSet />
        </MarketingDevice>
      </div>
      <div className="absolute right-0 top-[10%] w-[38%] md:w-[46%]">
        <MarketingDevice
          pose="flat"
          label={dietShot.alt}
          imageSrc={marketingPhoneShotSrc(dietShot, colorMode)}
          eager
        />
      </div>
      <p className="mt-4 text-center text-base font-semibold text-brand-accent">
        Essayez l’aperçu : validez la série, puis terminez la séance
      </p>
    </div>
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
  socialProof,
  className,
}: MarketingHeroProps) {
  const label = badge ?? eyebrow

  if (variant === 'product') {
    return (
      <section className={cn('relative overflow-x-clip bg-bg', className)}>
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-12 pt-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12 md:py-20">
          <div className="min-w-0">
            {label ? (
              <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-accent">
                {label}
              </p>
            ) : null}
            <h1 className="mt-3 font-display text-[2rem] font-bold leading-[1.12] tracking-tight text-foreground md:text-5xl">
              <HeroHeadline
                headline={headline}
                headlineHighlight={headlineHighlight}
                headlineAfter={headlineAfter}
              />
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-text2 md:mt-5 md:text-lg">
              {description}
            </p>
            <div className="mt-6 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center md:mt-8">
              <Button variant="pill" size="lg" className="h-14 w-full shrink-0 px-7 sm:w-auto" asChild>
                <Link to={ctaTo}>{ctaLabel}</Link>
              </Button>
              {/* Mobile : Google Play reste dans la barre collante, un seul CTA dans le hero. */}
              <PlayStoreLink size="lg" className="hidden w-full shrink-0 sm:inline-flex sm:w-auto" />
            </div>
            <p className="mt-3 text-base text-text3">
              Gratuit pour démarrer · Sans carte · Même compte web et Android
            </p>
            {socialProof}
          </div>

          <HeroScreens />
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
