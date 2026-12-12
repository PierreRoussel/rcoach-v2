import { useEffect, useState } from 'react'

import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { cn } from '@/lib/utils'

const WEEKS = [
  { label: 'S1', value: 0.42 },
  { label: 'S2', value: 0.55 },
  { label: 'S3', value: 0.48 },
  { label: 'S4', value: 0.68 },
  { label: 'S5', value: 0.74 },
  { label: 'S6', value: 0.91 },
] as const

/**
 * Mini écran : barres de volume qui se remplissent, tap pour booster.
 */
export function DemoChart() {
  const [filled, setFilled] = useState(false)
  const [boost, setBoost] = useState(0)
  const [selected, setSelected] = useState(5)

  useEffect(() => {
    const id = window.setTimeout(() => setFilled(true), 120)
    return () => window.clearTimeout(id)
  }, [])

  function tapBar(index: number) {
    setSelected(index)
    setBoost((prev) => Math.min(0.18, prev + 0.04))
  }

  return (
    <div className="mkt-demo flex h-full flex-col">
      <header className="mkt-demo-top">
        <p className="mkt-demo-kicker">Progression</p>
        <p className="mkt-demo-title">Volume hebdo</p>
      </header>

      <div className="mkt-demo-body flex flex-1 flex-col justify-end gap-4 px-4 pb-5 pt-3">
        <div className="flex items-end justify-between gap-2" data-testid="demo-chart-bars">
          {WEEKS.map((week, index) => {
            const height = Math.min(1, week.value + (index === selected ? boost : 0))
            return (
              <button
                key={week.label}
                type="button"
                className={cn(
                  'mkt-demo-bar-wrap',
                  selected === index && 'is-selected',
                )}
                aria-label={`Semaine ${week.label}, volume ${Math.round(height * 100)}`}
                onClick={() => tapBar(index)}
              >
                <span
                  className={cn('mkt-demo-bar', filled && 'is-filled')}
                  style={{
                    ['--mkt-bar' as string]: `${Math.round(height * 100)}%`,
                    transitionDelay: `${index * 70}ms`,
                  }}
                />
                <span className="mkt-demo-bar-label">{week.label}</span>
              </button>
            )
          })}
        </div>

        <MarketingReveal immediate variant="fade" delayMs={400}>
          <div className="mkt-demo-chip justify-between">
            <span>Charge max</span>
            <strong data-testid="demo-chart-pr">+{Math.round(12 + boost * 40)}%</strong>
          </div>
        </MarketingReveal>
        <p className="text-center text-[11px] text-[color:var(--mkt-demo-muted)]">
          Touchez une barre
        </p>
      </div>
    </div>
  )
}
