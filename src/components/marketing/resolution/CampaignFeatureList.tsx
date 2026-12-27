import {
  BookOpen,
  CalendarCheck,
  ChartColumn,
  Flame,
  Medal,
  NotebookPen,
  Radar,
  ScanBarcode,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react'

import {
  isPremiumCampaignFeature,
  sortCampaignFeatures,
  type CampaignFeature,
  type CampaignFeatureIcon,
} from '@/lib/marketing/resolution-campaigns'
import { PREMIUM_PLAN } from '@/lib/subscription/plans'
import { cn } from '@/lib/utils'

const ICONS: Record<CampaignFeatureIcon, LucideIcon> = {
  journal: NotebookPen,
  barcode: ScanBarcode,
  sparkles: Sparkles,
  target: Target,
  radar: Radar,
  calendar: CalendarCheck,
  timer: Timer,
  trophy: Trophy,
  trending: TrendingUp,
  library: BookOpen,
  chart: ChartColumn,
  flame: Flame,
  medal: Medal,
  friends: Users,
}

/** Fonctions phares de la campagne : gratuites d'abord, Premium signalées avec l'essai. */
export function CampaignFeatureList({ features }: { features: CampaignFeature[] }) {
  return (
    <section className="rounded-[20px] bg-surface p-5" aria-labelledby="campaign-features-title">
      <h2 id="campaign-features-title" className="text-base font-bold">
        Tout pour y arriver
      </h2>
      <p className="mt-1 text-sm text-text2">Gratuit, sans pub. Premium si tu veux aller plus loin.</p>
      <ul className="mt-4 flex flex-col gap-4" data-testid="campaign-features">
        {sortCampaignFeatures(features).map((feature, index) => {
          const Icon = ICONS[feature.icon]
          const premium = isPremiumCampaignFeature(feature)
          return (
            <li
              key={feature.title}
              className="rs-rise flex gap-3.5"
              style={{ animationDelay: `${150 + index * 70}ms` }}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-10 flex-none place-items-center rounded-[12px] bg-surface2 text-sage',
                  premium && 'text-brand-accent',
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[15px] font-semibold">{feature.title}</span>
                  {premium ? (
                    <span className="text-xs font-semibold text-brand-accent">
                      Premium · essai {PREMIUM_PLAN.trialDays} j
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-sm text-text2">{feature.text}</span>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
