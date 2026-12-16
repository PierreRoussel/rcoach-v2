import { cn } from '@/lib/utils'

type SetPrescriptionExtrasProps = {
  extras: string[]
  className?: string
}

/**
 * Cibles secondaires (tempo, distance) : ligne discrète alignée à droite sous la série.
 * Les cibles de colonne (fourchette, % 1RM) s'affichent sous leur champ via `SetPerformanceInputs`.
 */
export function SetPrescriptionExtras({ extras, className }: SetPrescriptionExtrasProps) {
  if (extras.length === 0) {
    return null
  }

  return (
    <p
      className={cn('text-right font-data text-[11px] font-semibold text-text3', className)}
      aria-label="Cibles de la série"
      data-testid="set-prescription-extras"
    >
      {extras.join(' · ')}
    </p>
  )
}
