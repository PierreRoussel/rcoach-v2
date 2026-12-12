import { useState } from 'react'

import { bumpWeightKg, formatWeightKg } from '@/components/marketing/demo/demo-math'
import { cn } from '@/lib/utils'

type SetRow = {
  id: number
  reps: number
  weightKg: number
  done: boolean
}

const INITIAL: SetRow[] = [
  { id: 1, reps: 8, weightKg: 140, done: true },
  { id: 2, reps: 8, weightKg: 140, done: true },
  { id: 3, reps: 6, weightKg: 140, done: false },
]

/**
 * Mini écran : valider une série + bump de surcharge progressive.
 */
export function DemoLogSet() {
  const [sets, setSets] = useState(INITIAL)
  const [suggested, setSuggested] = useState(142.5)
  const [lastValidatedId, setLastValidatedId] = useState<number | null>(null)
  const [message, setMessage] = useState('Surcharge suggérée')

  const pending = sets.find((set) => !set.done)

  function validateSet() {
    if (!pending) {
      return
    }
    const id = pending.id
    setSets((prev) =>
      prev.map((set) =>
        set.id === id ? { ...set, done: true, weightKg: suggested } : set,
      ),
    )
    setLastValidatedId(id)
    setMessage('Série validée')
    window.setTimeout(() => setLastValidatedId(null), 700)

    const remaining = sets.filter((set) => !set.done && set.id !== id)
    if (remaining.length === 0) {
      setMessage('Séance nickel')
      setSuggested((weight) => bumpWeightKg(weight))
    }
  }

  function bump() {
    setSuggested((weight) => bumpWeightKg(weight))
    setMessage('Surcharge +2,5 kg')
  }

  return (
    <div className="mkt-demo flex h-full flex-col">
      <header className="mkt-demo-top">
        <p className="mkt-demo-kicker">Séance active</p>
        <p className="mkt-demo-title">Développé couché</p>
      </header>

      <div className="mkt-demo-body flex flex-1 flex-col gap-3 px-3 pb-4 pt-2">
        <ul className="space-y-2">
          {sets.map((set) => (
            <li
              key={set.id}
              className={cn(
                'mkt-demo-set',
                set.done && 'is-done',
                lastValidatedId === set.id && 'is-pop',
              )}
              data-testid={`demo-set-${set.id}`}
            >
              <span className="mkt-demo-set-idx">S{set.id}</span>
              <span>
                {set.reps} × {formatWeightKg(set.weightKg)} kg
              </span>
              <span className="mkt-demo-set-status" aria-hidden>
                {set.done ? '✓' : '○'}
              </span>
            </li>
          ))}
        </ul>

        <div
          className={cn('mkt-demo-overload', lastValidatedId != null && 'is-flash')}
          data-testid="demo-overload"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--mkt-demo-accent)]">
            {message}
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-[color:var(--mkt-demo-text)]">
            {formatWeightKg(suggested)}{' '}
            <span className="text-sm font-semibold text-[color:var(--mkt-demo-muted)]">kg</span>
          </p>
        </div>

        <div className="mt-auto flex flex-col gap-2">
          <button type="button" className="mkt-demo-btn-tonal" onClick={bump}>
            +2,5 kg
          </button>
          <button
            type="button"
            className="mkt-demo-btn-cta"
            onClick={validateSet}
            disabled={!pending}
            data-testid="demo-validate-set"
          >
            {pending ? 'Valider la série' : 'Terminé'}
          </button>
        </div>
      </div>
    </div>
  )
}
