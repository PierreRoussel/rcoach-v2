import { Check } from 'lucide-react'

import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import {
  COACH_SHOWCASE_FEATURES,
  coachShotSrc,
  type CoachShowcaseFeature,
  type CoachShowcaseShot,
} from '@/content/marketing/coach-landing'
import { useTheme } from '@/design-system'
import { cn } from '@/lib/utils'

/** Capture du cockpit dans un cadre de navigateur sobre (même cadre pour toute la page). */
export function CoachBrowserShot({
  shot,
  className,
  priority = false,
}: {
  shot: CoachShowcaseShot
  className?: string
  priority?: boolean
}) {
  const { colorMode } = useTheme()
  return (
    <figure
      className={cn(
        'overflow-hidden rounded-[20px] border border-border/60 bg-surface shadow-[0_24px_60px_-28px_rgba(0,0,0,0.35)]',
        className,
      )}
    >
      <div aria-hidden className="flex items-center gap-1.5 border-b border-border/60 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-text3/40" />
        <span className="size-2.5 rounded-full bg-text3/40" />
        <span className="size-2.5 rounded-full bg-text3/40" />
        <span className="ml-3 truncate text-[11px] text-text3">rcoach.fr/coach</span>
      </div>
      <img
        src={coachShotSrc(shot.image, colorMode)}
        alt={shot.alt}
        width={shot.width}
        height={shot.height}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className="block h-auto w-full"
      />
    </figure>
  )
}

/** Fonctionnalités vitrines en rangées alternées : texte orienté bénéfice + capture réelle. */
export function CoachFeatureShowcase() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-16 md:py-24" aria-labelledby="coach-showcase">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-bold tracking-widest text-brand-accent uppercase">
          Le cockpit coach
        </p>
        <h2
          id="coach-showcase"
          className="mt-3 text-3xl font-bold tracking-tight text-balance md:text-4xl"
        >
          Un assistant qui surveille vos clients à votre place
        </h2>
        <p className="mt-4 text-base text-text2 text-pretty md:text-lg">
          RCoach lit les séances, la diète et le poids de chaque client, puis vous dit où agir.
          Captures réelles de l’espace coach, données de démonstration.
        </p>
      </div>

      <div className="mt-14 space-y-20 md:mt-20 md:space-y-28">
        {COACH_SHOWCASE_FEATURES.map((feature, index) => {
          if (feature.wide) {
            return (
              <MarketingReveal key={feature.id} variant="up" className="space-y-8">
                <ShowcaseText feature={feature} wide />
                <CoachBrowserShot shot={feature.shot} />
              </MarketingReveal>
            )
          }
          const reversed = index % 2 === 1
          return (
            <MarketingReveal
              key={feature.id}
              variant="up"
              className="grid items-center gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-12"
            >
              <div className={cn(reversed && 'md:order-2')}>
                <ShowcaseText feature={feature} />
              </div>
              <CoachBrowserShot shot={feature.shot} className={cn(reversed && 'md:order-1')} />
            </MarketingReveal>
          )
        })}
      </div>
    </section>
  )
}

function ShowcaseText({
  feature,
  wide = false,
}: {
  feature: CoachShowcaseFeature
  wide?: boolean
}) {
  return (
    <div
      data-testid={`coach-showcase-${feature.id}`}
      className={cn(wide && 'grid gap-6 md:grid-cols-2 md:gap-12')}
    >
      <div>
        <p className="text-xs font-bold tracking-widest text-brand-accent uppercase">
          {feature.eyebrow}
        </p>
        <h3 className="mt-3 text-2xl font-bold tracking-tight text-balance md:text-3xl">
          {feature.title}
        </h3>
        <p className="mt-4 text-text2 text-pretty">{feature.description}</p>
      </div>
      <ul className={cn('space-y-2.5 text-sm', wide ? 'md:self-end' : 'mt-5')}>
        {feature.bullets.map((bullet) => (
          <li key={bullet} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-sage" aria-hidden />
            <span>{bullet}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
