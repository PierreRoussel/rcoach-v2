import { DemoBodyMap } from '@/components/marketing/demo/DemoBodyMap'
import { DemoChart } from '@/components/marketing/demo/DemoChart'
import { DemoLogSet } from '@/components/marketing/demo/DemoLogSet'
import { MarketingDevice } from '@/components/marketing/MarketingDevice'
import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { cn } from '@/lib/utils'

type ProductScreensSectionProps = {
  className?: string
}

const DEMOS = [
  {
    id: 'body',
    pose: 'left' as const,
    title: 'Carte musculaire réelle',
    caption: 'La heatmap Stats de l’app — tapez un muscle pour la chauffer.',
    label: 'Démo carte musculaire',
    Screen: DemoBodyMap,
  },
  {
    id: 'chart',
    pose: 'mid' as const,
    title: 'Volume comme dans Stats',
    caption: 'KPIs + barres hebdo : le même langage visuel que l’app.',
    label: 'Démo progression volume',
    Screen: DemoChart,
  },
  {
    id: 'set',
    pose: 'right' as const,
    title: 'Séance → récap records',
    caption: 'Terminez la séance : écran de récompense avec PR et tonnage.',
    label: 'Démo séance et récap',
    Screen: DemoLogSet,
  },
] as const

export function ProductScreensSection({ className }: ProductScreensSectionProps) {
  return (
    <section className={cn('bg-surface py-16 md:py-24', className)} id="demo">
      <div className="mx-auto max-w-6xl px-5">
        <MarketingReveal variant="up">
          <MarketingSectionHeader
            eyebrow="Essayez"
            title="Les vrais écrans, en HTML"
            description="Stats, séance active et récap post-séance — même structure que dans RCoach, cliquable ici."
            className="mb-12 md:mb-14"
          />
        </MarketingReveal>

        <ul className="grid gap-12 sm:grid-cols-3 sm:gap-8">
          {DEMOS.map((demo, index) => (
            <MarketingReveal
              key={demo.id}
              as="li"
              variant="up"
              delayMs={index * 110}
              className="mx-auto w-full max-w-[260px] list-none"
            >
              <MarketingDevice pose={demo.pose} label={demo.label}>
                <demo.Screen />
              </MarketingDevice>
              <div className="mt-5 text-center sm:text-left">
                <h3 className="font-display text-base font-bold text-foreground">{demo.title}</h3>
                <p className="mt-1.5 text-sm leading-snug text-text2">{demo.caption}</p>
              </div>
            </MarketingReveal>
          ))}
        </ul>
      </div>
    </section>
  )
}
