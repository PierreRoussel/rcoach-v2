import { MarketingDevice } from '@/components/marketing/MarketingDevice'
import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { useTheme } from '@/design-system'
import { MARKETING_PHONE_SHOTS, marketingPhoneShotSrc } from '@/lib/seo/site'
import { cn } from '@/lib/utils'

type ProductScreensSectionProps = {
  className?: string
}

const SHOTS = [
  {
    shot: MARKETING_PHONE_SHOTS[0],
    title: 'Séances du jour',
    caption: 'Ouvrez, lancez, progressez — sans friction.',
  },
  {
    shot: MARKETING_PHONE_SHOTS[1],
    title: 'Stats & volume',
    caption: 'Voyez ce qui monte vraiment semaine après semaine.',
  },
  {
    shot: MARKETING_PHONE_SHOTS[2],
    title: 'Surcharge progressive',
    caption: 'La suggestion au moment de logger la série.',
  },
] as const

export function ProductScreensSection({ className }: ProductScreensSectionProps) {
  const { colorMode } = useTheme()

  return (
    <section className={cn('bg-surface py-16 md:py-24', className)} id="demo">
      <div className="mx-auto max-w-6xl px-5">
        <MarketingReveal variant="up">
          <MarketingSectionHeader
            eyebrow="Produit"
            title="L’app telle qu’elle est"
            description="Captures de l’app : accueil, statistiques et surcharge progressive."
            className="mb-12 md:mb-14"
          />
        </MarketingReveal>

        <ul className="grid gap-12 sm:grid-cols-3 sm:gap-8">
          {SHOTS.map((item, index) => (
            <MarketingReveal
              key={item.shot.src}
              as="li"
              variant="up"
              delayMs={index * 120}
              className="mx-auto w-full max-w-[260px] list-none"
            >
              <MarketingDevice
                label={item.shot.alt}
                imageSrc={marketingPhoneShotSrc(item.shot, colorMode)}
              />
              <div className="mt-5 text-center sm:text-left">
                <h3 className="font-display text-base font-bold text-foreground">{item.title}</h3>
                <p className="mt-1.5 text-base leading-snug text-text2">{item.caption}</p>
              </div>
            </MarketingReveal>
          ))}
        </ul>
      </div>
    </section>
  )
}
