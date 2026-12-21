import { Pill } from '@/design-system'
import type { MarketingFeatureTier } from '@/content/marketing/features-catalog'
import { cn } from '@/lib/utils'

type MarketingSectionHeaderProps = {
  eyebrow?: string
  title: string
  description?: string
  className?: string
  align?: 'left' | 'center'
  titleId?: string
}

export function MarketingSectionHeader({
  eyebrow,
  title,
  description,
  className,
  align = 'left',
  titleId,
}: MarketingSectionHeaderProps) {
  return (
    <div
      className={cn(
        'max-w-3xl',
        align === 'center' && 'mx-auto text-center',
        className,
      )}
    >
      {eyebrow ? (
        <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-brand-accent">
          {eyebrow}
        </p>
      ) : null}
      <h2
        id={titleId}
        className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground md:text-4xl"
      >
        {title}
      </h2>
      {description ? (
        <p className="mt-3 text-base leading-relaxed text-text2 md:text-lg">{description}</p>
      ) : null}
    </div>
  )
}

export function FeatureTierPill({ tier }: { tier: MarketingFeatureTier }) {
  return (
    <Pill tone={tier === 'premium' ? 'solid-purple' : 'secondary'} className="text-[13px]">
      {tier === 'premium' ? 'Premium' : 'Gratuit'}
    </Pill>
  )
}
