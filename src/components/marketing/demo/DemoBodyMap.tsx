import { useMemo, useState } from 'react'

import { HumanBodyHeatmap } from '@/components/stats/BodyHeatmap'
import { cn } from '@/lib/utils'

const ZONES = [
  { id: 'chest', label: 'Pectoraux' },
  { id: 'back', label: 'Dos' },
  { id: 'shoulders', label: 'Épaules' },
  { id: 'legs', label: 'Jambes' },
  { id: 'glutes', label: 'Fessiers' },
  { id: 'abs', label: 'Abdos' },
] as const

/**
 * Écran stats-like : vraie heatmap app + taps pour chauffer les zones.
 */
export function DemoBodyMap() {
  const [heat, setHeat] = useState<Record<string, number>>({
    chest: 0.55,
    back: 0.35,
    shoulders: 0.4,
    legs: 0.25,
    glutes: 0.2,
    abs: 0.15,
    biceps: 0.3,
    triceps: 0.28,
    forearms: 0.1,
    calves: 0.12,
  })
  const [active, setActive] = useState<(typeof ZONES)[number]['id']>('chest')

  const intensities = useMemo(() => heat, [heat])

  function tapZone(id: (typeof ZONES)[number]['id']) {
    setActive(id)
    setHeat((prev) => ({
      ...prev,
      [id]: Math.min(1, (prev[id] ?? 0) + 0.18),
    }))
  }

  const activeLabel = ZONES.find((zone) => zone.id === active)?.label ?? 'Muscle'

  return (
    <div className="mkt-demo mkt-demo-light-stats flex h-full flex-col">
      <header className="mkt-demo-top">
        <p className="mkt-demo-kicker">Stats</p>
        <p className="mkt-demo-title">Carte musculaire</p>
      </header>

      <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-3 pt-2">
        <div
          className="dark mkt-demo-heatmap-wrap rounded-[16px] bg-[color:var(--mkt-demo-surface)] p-1"
          data-theme="sports-candy"
        >
          <HumanBodyHeatmap
            intensities={intensities}
            compact
            showLegend={false}
            showSideLabels
            legendVariant="stats"
            className="mkt-demo-heatmap"
          />
        </div>

        <p className="text-center text-[10px] text-[color:var(--mkt-demo-muted)]">
          Touchez un muscle pour chauffer
        </p>

        <div className="flex flex-wrap justify-center gap-1.5">
          {ZONES.map((zone) => (
            <button
              key={zone.id}
              type="button"
              className={cn(
                'rounded-full px-2.5 py-1 text-[10px] font-semibold',
                active === zone.id
                  ? 'bg-[color:var(--mkt-demo-accent)] text-[#1a1b1f]'
                  : 'bg-[color:var(--mkt-demo-surface)] text-[color:var(--mkt-demo-text)]',
              )}
              aria-label={zone.label}
              onClick={() => tapZone(zone.id)}
            >
              {zone.label}
            </button>
          ))}
        </div>

        <div className="mkt-demo-chip mx-auto" data-testid="demo-body-active">
          <span>{activeLabel}</span>
          <strong>{Math.round((heat[active] ?? 0) * 100)}%</strong>
        </div>
      </div>
    </div>
  )
}
