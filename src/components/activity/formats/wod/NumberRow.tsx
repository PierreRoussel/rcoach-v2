import { Minus, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'

/** Réglage au pouce : libellé, moins, valeur, plus. */
export function NumberRow({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string
  value: number
  display?: string
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
}) {
  // Un pas arrondit au multiple : 12 → 15 → 20 quand on avance de 5.
  const move = (direction: 1 | -1) => {
    const next = direction > 0 ? Math.floor(value / step + 1) * step : Math.ceil(value / step - 1) * step
    onChange(Math.min(max, Math.max(min, next)))
  }
  return (
    <div role="group" aria-label={label} className="flex min-h-[52px] items-center justify-between gap-2">
      <span className="min-w-0 text-base">{label}</span>
      <div className="flex shrink-0 items-center gap-1">
        <Button type="button" variant="soft" size="icon" className="bg-surface2" aria-label={`${label} : moins`} disabled={value <= min} onClick={() => move(-1)}>
          <Minus className="size-5" />
        </Button>
        <span className="min-w-[76px] text-center text-xl font-bold" aria-live="polite">
          {display ?? value}
        </span>
        <Button type="button" variant="soft" size="icon" className="bg-surface2" aria-label={`${label} : plus`} disabled={value >= max} onClick={() => move(1)}>
          <Plus className="size-5" />
        </Button>
      </div>
    </div>
  )
}
