import { MarketingReveal } from '@/components/marketing/MarketingReveal'

const VALUE_PROPS = [
  {
    title: 'Une app, pas trois',
    label: 'Séances, macros et objectif poids au même endroit.',
  },
  {
    title: 'Pensé pour la salle',
    label: 'Dernière perf, repos, surcharge — sous le pouce.',
  },
  {
    title: 'Gratuit pour démarrer',
    label: 'Macros, poids, séances — sans carte. Premium si besoin.',
  },
  {
    title: 'Sur Android',
    label: 'Google Play + Wear OS, même compte que le web.',
  },
] as const

export function HomeValueProps() {
  return (
    <section className="border-y border-line bg-bg" aria-label="Pourquoi RCoach">
      <div className="mx-auto max-w-5xl px-5 py-14 md:py-16">
        <div className="grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-4 md:gap-8">
          {VALUE_PROPS.map((item, index) => (
            <MarketingReveal key={item.title} variant="up" delayMs={index * 70}>
              <p className="font-display text-base font-bold tracking-tight text-foreground md:text-lg">
                {item.title}
              </p>
              <p className="mt-2 text-base leading-snug text-text2">{item.label}</p>
            </MarketingReveal>
          ))}
        </div>
      </div>
    </section>
  )
}
