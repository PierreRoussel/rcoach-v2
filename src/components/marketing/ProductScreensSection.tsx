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
    title: 'Touchez un muscle',
    caption: 'La carte chauffe — voyez ce que vous avez vraiment travaillé.',
    label: 'Démo carte musculaire',
    Screen: DemoBodyMap,
  },
  {
    id: 'chart',
    pose: 'mid' as const,
    title: 'Voyez le volume monter',
    caption: 'Barres animées : tapez une semaine pour booster la courbe.',
    label: 'Démo progression volume',
    Screen: DemoChart,
  },
  {
    id: 'set',
    pose: 'right' as const,
    title: 'Validez une série',
    caption: 'Bump +2,5 kg puis validez — le geste de surcharge progressive.',
    label: 'Démo validation de série',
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
            title="Cliquez dans l’app — pas une capture"
            description="Trois gestes réels : heatmap, courbe de volume, validation de série avec surcharge."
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
