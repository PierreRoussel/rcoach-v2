import { useId } from 'react'

import { perceivedEffortWord } from '@/lib/activity/effort'
import { cn } from '@/lib/utils'

const VALUES = Array.from({ length: 10 }, (_, index) => index + 1)

/** Ressenti de 1 à 10 : dix barres qui montent. */
export function EffortScale({
  value,
  onChange,
}: {
  value: number | null
  onChange: (value: number) => void
}) {
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="rounded-[20px] bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="text-base font-bold">
          C’était comment ?
        </h2>
        <p className="text-sm text-text2" aria-live="polite">
          {value ? `${value} sur 10, ${perceivedEffortWord(value).toLowerCase()}` : 'Facultatif'}
        </p>
      </div>
      <div role="group" aria-labelledby={titleId} className="mt-4 grid h-[132px] grid-cols-10 items-end gap-1">
        {VALUES.map((step) => (
          <button
            key={step}
            type="button"
            aria-pressed={step === value}
            aria-label={`${step} sur 10, ${perceivedEffortWord(step).toLowerCase()}`}
            onClick={() => onChange(step)}
            style={{ height: `${36 + step * 6.4}%` }}
            className={cn(
              'flex min-h-11 min-w-0 items-end justify-center rounded-[10px] pb-2 text-sm font-bold',
              'outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
              value && step <= value ? 'bg-(--sport) text-bg' : 'bg-surface2 text-foreground',
            )}
          >
            {step}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-text2">Personne d’autre ne voit ta réponse.</p>
    </section>
  )
}
