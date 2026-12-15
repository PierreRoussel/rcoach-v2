import { cn } from '@/lib/utils'
import {
  formatSetPrescriptionChips,
  type SetPrescription,
} from '@/lib/workout/set-prescription'

type SetPrescriptionChipsProps = {
  set: SetPrescription & { reps?: number | null }
  className?: string
}

/** Cibles de prescription en chips compactes (« 8–12 », « Tempo 3010 »…). */
export function SetPrescriptionChips({ set, className }: SetPrescriptionChipsProps) {
  const chips = formatSetPrescriptionChips(set)
  if (chips.length === 0) {
    return null
  }

  return (
    <ul
      className={cn('flex flex-wrap items-center gap-1', className)}
      aria-label="Cibles de la série"
      data-testid="set-prescription-chips"
    >
      {chips.map((chip) => (
        <li
          key={chip}
          className="rounded-full bg-surface2 px-2 py-0.5 font-data text-[11px] font-semibold text-text2"
        >
          {chip}
        </li>
      ))}
    </ul>
  )
}
