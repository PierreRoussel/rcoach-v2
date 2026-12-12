import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { PlayStoreLink } from '@/components/marketing/PlayStoreLink'
import { Button } from '@/components/ui/button'
import { BrandLogo } from '@/design-system'
import { MARKETING_PHONE_SHOTS } from '@/lib/seo/site'
import { cn } from '@/lib/utils'

type MarketingHeroProps = {
  /** @deprecated Prefer `badge` — kept for pages that still pass eyebrow. */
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
  variant?: 'split' | 'centered' | 'product'
  /** Kept for API compat; mockup fan is replaced by product screenshots. */
  showMockups?: boolean
  showPlayStore?: boolean
  className?: string
}

export function MarketingHero({
  eyebrow,
  badge,
  headline,
  headlineHighlight,
  headlineAfter,
  description,
  ctaLabel = 'Créer un compte',
  ctaTo = '/auth/register',
  secondaryCtaLabel,
  secondaryCtaTo = '/fonctionnalites',
  variant = 'split',
  showPlayStore = false,
  className,
}: MarketingHeroProps) {
  const label = badge ?? eyebrow

  if (variant === 'product') {
    const heroShot = MARKETING_PHONE_SHOTS[0]
    return (
      <section className={cn('relative bg-bg', className)}>
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:gap-12 md:py-20">
          <div className="min-w-0">
            <BrandLogo imageClassName="size-12 rounded-2xl md:size-14" />
            {label ? (
              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
                {label}
              </p>
            ) : null}
            <h1 className="mt-3 font-display text-[2rem] font-bold leading-[1.12] tracking-tight text-foreground md:text-5xl">
              {headlineHighlight ? (
                <>
                  {headline}
                  <span className="text-brand-accent">{headlineHighlight}</span>
                  {headlineAfter}
                </>
              ) : (
                headline
              )}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-text2 md:text-lg">
              {description}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Button variant="pill" size="lg" className="h-14 px-6" asChild>
                <Link to={ctaTo}>{ctaLabel}</Link>
              </Button>
              <PlayStoreLink size="lg" />
              {secondaryCtaLabel ? (
                <Button variant="soft" size="lg" className="h-14 px-5" asChild>
                  <Link to={secondaryCtaTo}>
                    {secondaryCtaLabel}
                    <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </Button>
              ) : null}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[280px] md:max-w-[320px]">
            <div className="overflow-hidden rounded-[28px] bg-surface2">
              <img
                src={heroShot.src}
                alt={heroShot.alt}
                width={1080}
                height={1920}
                decoding="async"
                fetchPriority="high"
                className="block h-auto w-full"
              />
            </div>
          </div>
        </div>
      </section>
    )
  }

  if (variant === 'centered') {
    return (
      <section className={cn('relative bg-bg', className)}>
        <div className="relative mx-auto max-w-3xl px-5 py-16 text-center md:py-24">
          {label ? (
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
              {label}
            </p>
          ) : null}

          <h1 className="mt-4 font-display text-4xl font-bold leading-[1.1] tracking-tight text-foreground md:text-5xl">
            {headlineHighlight ? (
              <>
                {headline}
                <span className="text-brand-accent">{headlineHighlight}</span>
                {headlineAfter}
              </>
            ) : (
              headline
            )}
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-text2 md:text-lg">
            {description}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button variant="pill" size="lg" className="h-14 px-6" asChild>
              <Link to={ctaTo}>{ctaLabel}</Link>
            </Button>
            {showPlayStore ? <PlayStoreLink size="lg" /> : null}
            {secondaryCtaLabel ? (
              <Button variant="soft" size="lg" className="h-14 px-5" asChild>
                <Link to={secondaryCtaTo}>
                  {secondaryCtaLabel}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className={cn('relative bg-bg', className)}>
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-2 md:items-center md:py-20">
        <div>
          {label ? (
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
              {label}
            </p>
          ) : null}
          <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-foreground md:text-5xl">
            {headline}
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-text2 md:text-lg">
            {description}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="pill" size="lg" className="h-14 px-6" asChild>
              <Link to={ctaTo}>{ctaLabel}</Link>
            </Button>
            {showPlayStore ? <PlayStoreLink size="lg" /> : null}
            {secondaryCtaLabel ? (
              <Button variant="soft" size="lg" className="h-14 px-5" asChild>
                <Link to={secondaryCtaTo}>{secondaryCtaLabel}</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
