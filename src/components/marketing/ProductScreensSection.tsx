import { MARKETING_PHONE_SHOTS } from '@/lib/seo/site'
import { cn } from '@/lib/utils'

import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'

type ProductScreensSectionProps = {
  className?: string
}

export function ProductScreensSection({ className }: ProductScreensSectionProps) {
  const shots = MARKETING_PHONE_SHOTS.slice(1)

  return (
    <section className={cn('bg-surface py-14 md:py-16', className)}>
      <div className="mx-auto max-w-6xl px-5">
        <MarketingSectionHeader
          eyebrow="Dans l’app"
          title="Le carnet de salle, sans le papier"
          description="Charges, repos, macros et stats — les écrans réels de RCoach, pas une maquette générique."
          className="mb-10"
        />
        <ul className="grid gap-6 sm:grid-cols-3">
          {shots.map((shot) => (
            <li key={shot.src} className="mx-auto w-full max-w-[240px]">
              <div className="overflow-hidden rounded-[24px] bg-surface2">
                <img
                  src={shot.src}
                  alt={shot.alt}
                  width={1080}
                  height={1920}
                  loading="lazy"
                  decoding="async"
                  className="block h-auto w-full"
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
