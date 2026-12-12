import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

const WEEKS = [
  { label: 'S1', kg: 12_400 },
  { label: 'S2', kg: 13_800 },
  { label: 'S3', kg: 12_900 },
  { label: 'S4', kg: 15_200 },
  { label: 'S5', kg: 16_100 },
  { label: 'S6', kg: 18_400 },
] as const

const MAX = 20_000

/**
 * Écran stats-like : KPIs + barres de volume cliquables.
 */
export function DemoChart() {
  const [filled, setFilled] = useState(false)
  const [selected, setSelected] = useState(5)
  const [boost, setBoost] = useState(0)

  useEffect(() => {
    const id = window.setTimeout(() => setFilled(true), 80)
    return () => window.clearTimeout(id)
  }, [])

  function tapBar(index: number) {
    setSelected(index)
    setBoost((prev) => Math.min(2_400, prev + 600))
  }

  const selectedWeek = WEEKS[selected] ?? WEEKS[5]
  const selectedVolume = (selectedWeek?.kg ?? 0) + (selected === 5 ? boost : 0)

  return (
    <div className="mkt-demo flex h-full flex-col">
      <header className="mkt-demo-top">
        <p className="mkt-demo-kicker">Stats</p>
        <p className="mkt-demo-title">Progression</p>
      </header>

      <div className="flex flex-1 flex-col gap-3 px-3 pb-4 pt-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-[16px] bg-[color:var(--mkt-demo-surface)] p-2.5">
            <p className="text-[10px] text-[color:var(--mkt-demo-muted)]">Volume 6 sem.</p>
            <p className="mt-1 text-[16px] font-bold tabular-nums text-[color:var(--mkt-demo-text)]">
              {(88_800 + boost).toLocaleString('fr-FR')} kg
            </p>
          </div>
          <div className="rounded-[16px] bg-[color:var(--mkt-demo-surface)] p-2.5">
            <p className="text-[10px] text-[color:var(--mkt-demo-muted)]">Meilleure sem.</p>
            <p
              className="mt-1 text-[16px] font-bold tabular-nums text-[color:var(--mkt-demo-accent)]"
              data-testid="demo-chart-pr"
            >
              +{Math.round(12 + boost / 200)}%
            </p>
          </div>
        </div>

        <div
          className="flex flex-1 items-end justify-between gap-1.5 rounded-[16px] bg-[color:var(--mkt-demo-surface)] px-2.5 pb-2 pt-4"
          data-testid="demo-chart-bars"
        >
          {WEEKS.map((week, index) => {
            const value = week.kg + (index === selected ? boost : 0)
            const height = Math.min(1, value / MAX)
            return (
              <button
                key={week.label}
                type="button"
                className={cn('mkt-demo-bar-wrap', selected === index && 'is-selected')}
                aria-label={`Semaine ${week.label}, volume ${value}`}
                onClick={() => tapBar(index)}
              >
                <span
                  className={cn('mkt-demo-bar', filled && 'is-filled')}
                  style={{
                    ['--mkt-bar' as string]: `${Math.round(height * 100)}%`,
                    transitionDelay: `${index * 60}ms`,
                  }}
                />
                <span className="mkt-demo-bar-label">{week.label}</span>
              </button>
            )
          })}
        </div>

        <div className="mkt-demo-chip justify-between">
          <span>{selectedWeek?.label}</span>
          <strong>{selectedVolume.toLocaleString('fr-FR')} kg</strong>
        </div>
        <p className="text-center text-[10px] text-[color:var(--mkt-demo-muted)]">
          Touchez une barre
        </p>
      </div>
    </div>
  )
}
