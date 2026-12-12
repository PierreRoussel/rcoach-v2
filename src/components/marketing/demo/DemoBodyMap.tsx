import { useState } from 'react'

import { cn } from '@/lib/utils'

type Zone = {
  id: string
  label: string
  path: string
}

const FRONT_ZONES: Zone[] = [
  {
    id: 'chest',
    label: 'Pectoraux',
    path: 'M38 52c6-8 18-10 28-2 4 3 6 8 5 13-8 4-20 5-30 1-3-4-4-8-3-12z',
  },
  {
    id: 'shoulders',
    label: 'Épaules',
    path: 'M22 48c-6 2-10 10-8 16 4 2 10 1 14-3 2-4 1-10-1-13-2-1-3 0-5 0zm72 0c-2 0-3-1-5 0-2 3-3 9-1 13 4 4 10 5 14 3 2-6-2-14-8-16z',
  },
  {
    id: 'abs',
    label: 'Abdos',
    path: 'M48 78h20c2 10 1 22-2 32H50c-3-10-4-22-2-32z',
  },
  {
    id: 'quads',
    label: 'Quadriceps',
    path: 'M42 118c2 18 3 34 2 48h12c2-14 1-30-1-48H42zm20 0c-2 18-3 34-1 48h12c-1-14 0-30 2-48H62z',
  },
]

/**
 * Mini écran : taper un muscle chauffe la carte (heatmap interactive).
 */
export function DemoBodyMap() {
  const [heat, setHeat] = useState<Record<string, number>>({
    chest: 0.35,
    shoulders: 0.2,
    abs: 0.15,
    quads: 0.1,
  })
  const [active, setActive] = useState<string | null>('chest')

  function tapZone(zone: Zone) {
    setActive(zone.id)
    setHeat((prev) => ({
      ...prev,
      [zone.id]: Math.min(1, (prev[zone.id] ?? 0) + 0.22),
    }))
  }

  const activeLabel = FRONT_ZONES.find((z) => z.id === active)?.label ?? 'Muscle'

  return (
    <div className="mkt-demo flex h-full flex-col">
      <header className="mkt-demo-top">
        <p className="mkt-demo-kicker">Cette semaine</p>
        <p className="mkt-demo-title">Carte musculaire</p>
      </header>

      <div className="mkt-demo-body flex flex-1 flex-col items-center justify-center gap-3 px-3">
        <p className="text-center text-[11px] text-[color:var(--mkt-demo-muted)]">
          Touchez un muscle
        </p>
        <svg
          viewBox="0 0 116 180"
          className="mkt-demo-body-svg h-[210px] w-auto"
          role="img"
          aria-label="Carte musculaire interactive"
        >
          <ellipse cx="58" cy="28" rx="14" ry="16" className="mkt-demo-body-base" />
          <path
            d="M34 48c8-6 40-6 48 0 8 6 12 18 10 30-2 8-6 14-10 18v52c0 8-4 14-10 14s-10-6-10-14v-24h-8v24c0 8-4 14-10 14s-10-6-10-14V96c-4-4-8-10-10-18-2-12 2-24 10-30z"
            className="mkt-demo-body-base"
          />
          {FRONT_ZONES.map((zone) => {
            const intensity = heat[zone.id] ?? 0
            return (
              <path
                key={zone.id}
                d={zone.path}
                role="button"
                tabIndex={0}
                aria-label={`${zone.label}, intensité ${Math.round(intensity * 100)} %`}
                className={cn(
                  'mkt-demo-muscle',
                  active === zone.id && 'is-active',
                )}
                style={{
                  fill: `color-mix(in srgb, #d8b26e ${Math.round(14 + intensity * 76)}%, #2a2438)`,
                }}
                onClick={() => tapZone(zone)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    tapZone(zone)
                  }
                }}
              />
            )
          })}
        </svg>

        <div className="mkt-demo-chip" data-testid="demo-body-active">
          <span>{activeLabel}</span>
          <strong>{Math.round((heat[active ?? 'chest'] ?? 0) * 100)}%</strong>
        </div>
      </div>
    </div>
  )
}
