import { AnimateIn, StaggerGroup } from '@/design-system'

const VALUE_PROPS = [
  {
    title: 'Séances',
    label: 'Séries, charges, repos et rappel de la dernière perf',
  },
  {
    title: 'Nutrition',
    label: 'Calories, macros et scan code-barres au quotidien',
  },
  {
    title: 'Progression',
    label: 'Suggestions de surcharge et historique des séances',
  },
  {
    title: 'Android',
    label: 'App Google Play + companion Wear OS',
  },
] as const

export function HomeValueProps() {
  return (
    <section className="border-y border-line bg-bg" aria-label="Ce que fait RCoach">
      <AnimateIn className="mx-auto max-w-5xl px-5 py-14 md:py-16">
        <StaggerGroup
          baseDelay={40}
          staggerMs={70}
          className="grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-4 md:gap-8"
        >
          {VALUE_PROPS.map((item) => (
            <div key={item.title}>
              <p className="font-display text-base font-bold tracking-tight text-foreground md:text-lg">
                {item.title}
              </p>
              <p className="mt-2 text-sm leading-snug text-text2">{item.label}</p>
            </div>
          ))}
        </StaggerGroup>
      </AnimateIn>
    </section>
  )
}
