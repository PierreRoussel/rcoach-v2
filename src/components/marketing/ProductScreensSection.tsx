import { MarketingPhone } from '@/components/marketing/MarketingPhone'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { AnimateIn, StaggerGroup } from '@/design-system'
import { MARKETING_PHONE_SHOTS } from '@/lib/seo/site'
import { cn } from '@/lib/utils'

type ProductScreensSectionProps = {
  className?: string
}

const POSES = ['left', 'mid', 'right'] as const

export function ProductScreensSection({ className }: ProductScreensSectionProps) {
  const shots = MARKETING_PHONE_SHOTS.slice(1)

  return (
    <section className={cn('bg-surface py-16 md:py-24', className)}>
      <div className="mx-auto max-w-6xl px-5">
        <AnimateIn>
          <MarketingSectionHeader
            eyebrow="Dans l’app"
            title="Le carnet de salle, sans le papier"
            description="Charges, repos, macros et stats — les écrans réels de RCoach, pas une maquette générique."
            className="mb-12 md:mb-14"
          />
        </AnimateIn>
        <StaggerGroup
          baseDelay={120}
          staggerMs={110}
          className="grid gap-10 sm:grid-cols-3 sm:gap-8"
        >
          {shots.map((shot, index) => (
            <div key={shot.src} className="mx-auto w-full max-w-[240px]">
              <MarketingPhone
                src={shot.src}
                alt={shot.alt}
                pose={POSES[index] ?? 'mid'}
              />
            </div>
          ))}
        </StaggerGroup>
      </div>
    </section>
  )
}
