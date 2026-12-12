import { MarketingPhone } from '@/components/marketing/MarketingPhone'
import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { MARKETING_PHONE_SHOTS } from '@/lib/seo/site'
import { cn } from '@/lib/utils'

type ProductScreensSectionProps = {
  className?: string
}

const SCREEN_COPY = [
  {
    pose: 'left' as const,
    title: 'Voir ce que vous travaillez',
    caption: 'Carte musculaire et volume — pour équilibrer la semaine.',
  },
  {
    pose: 'mid' as const,
    title: 'Monter les charges au bon moment',
    caption: 'Suggestion de surcharge pendant la séance, pas après.',
  },
  {
    pose: 'right' as const,
    title: 'Macros sans prise de tête',
    caption: 'Journal du jour, scan code-barres, objectifs visibles.',
  },
] as const

export function ProductScreensSection({ className }: ProductScreensSectionProps) {
  const shots = MARKETING_PHONE_SHOTS.slice(1)

  return (
    <section className={cn('bg-surface py-16 md:py-24', className)}>
      <div className="mx-auto max-w-6xl px-5">
        <MarketingReveal variant="up">
          <MarketingSectionHeader
            eyebrow="Preuve produit"
            title="Ce que vous voyez en salle"
            description="Pas une démo générique : les écrans réels de RCoach, ceux qui aident à enchaîner les séances."
            className="mb-12 md:mb-14"
          />
        </MarketingReveal>

        <ul className="grid gap-12 sm:grid-cols-3 sm:gap-8">
          {shots.map((shot, index) => {
            const copy = SCREEN_COPY[index]
            return (
              <MarketingReveal
                key={shot.src}
                as="li"
                variant="up"
                delayMs={index * 110}
                className="mx-auto w-full max-w-[240px] list-none"
              >
                <MarketingPhone src={shot.src} alt={shot.alt} pose={copy?.pose ?? 'mid'} />
                {copy ? (
                  <div className="mt-5 text-center sm:text-left">
                    <h3 className="font-display text-base font-bold text-foreground">
                      {copy.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-snug text-text2">{copy.caption}</p>
                  </div>
                ) : null}
              </MarketingReveal>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
