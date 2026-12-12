import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { FeatureDetailCard } from '@/components/marketing/FeatureDetailCard'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import {
  getFeaturesByIds,
  type CatalogFeature,
} from '@/content/marketing/features-catalog'
import { AnimateIn, StaggerGroup } from '@/design-system'
import { cn } from '@/lib/utils'

type FeatureSpotlightSectionProps = {
  title: string
  description?: string
  eyebrow?: string
  featureIds: readonly string[]
  linkTo?: string
  linkLabel?: string
  className?: string
}

export function FeatureSpotlightSection({
  title,
  description,
  eyebrow,
  featureIds,
  linkTo,
  linkLabel = 'En savoir plus',
  className,
}: FeatureSpotlightSectionProps) {
  const features = getFeaturesByIds([...featureIds])

  return (
    <section className={cn('mx-auto max-w-6xl px-5 py-16 md:py-24', className)}>
      <AnimateIn className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <MarketingSectionHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
        />
        {linkTo ? (
          <Link
            to={linkTo}
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-accent hover:underline"
          >
            {linkLabel}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : null}
      </AnimateIn>

      <StaggerGroup
        baseDelay={100}
        staggerMs={80}
        className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        {features.map((feature: CatalogFeature) => (
          <FeatureDetailCard key={feature.id} feature={feature} />
        ))}
      </StaggerGroup>
    </section>
  )
}
