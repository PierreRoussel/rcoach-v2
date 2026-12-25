import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { ExerciseKind } from '@/lib/workout/progressive-overload'
import {
  formatQuickAdjustStep,
  quickAdjustFields,
  stepSetValue,
  type QuickAdjustField,
} from '@/lib/workout/set-quick-adjust'

type SetQuickAdjustProps = {
  kind: ExerciseKind
  /** La colonne « + kg » (lest) est affichée. */
  addedLoad?: boolean
  setNumber: number
  values: { weightKg?: number | null; reps?: number | null }
  onChange: (patch: Partial<Record<QuickAdjustField, number>>) => void
  className?: string
}

const FIELD_NOUN: Record<QuickAdjustField, string> = {
  weightKg: 'charge',
  reps: 'répétitions',
}

/**
 * Ajustement d'un geste de la série à faire (± 2,5 kg, ± 1 rep) : pas de clavier à
 * ouvrir entre deux séries, cibles de 44 px utilisables d'une main.
 */
export function SetQuickAdjust({
  kind,
  addedLoad = false,
  setNumber,
  values,
  onChange,
  className,
}: SetQuickAdjustProps) {
  const fields = quickAdjustFields(kind, addedLoad)
  if (fields.length === 0) {
    return null
  }

  return (
    <div
      role="group"
      aria-label={`Ajustement rapide, série ${setNumber}`}
      className={cn(
        'grid gap-1.5',
        fields.length === 1 ? 'ml-auto w-1/2 grid-cols-2' : 'grid-cols-4',
        className,
      )}
      data-testid="set-quick-adjust"
    >
      {fields.flatMap((field) =>
        ([-1, 1] as const).map((direction) => {
          const next = stepSetValue(field, values[field], direction)
          const step = formatQuickAdjustStep(field)
          return (
            <Button
              key={`${field}${direction}`}
              type="button"
              variant="tonal"
              size="sm"
              className="min-w-0 px-1 font-data text-[13px] tabular-nums whitespace-nowrap"
              disabled={next == null}
              aria-label={`${direction > 0 ? 'Ajouter' : 'Retirer'} ${step} (${field === 'weightKg' && addedLoad ? 'lest' : FIELD_NOUN[field]}), série ${setNumber}`}
              onClick={() => {
                if (next != null) {
                  onChange({ [field]: next })
                }
              }}
            >
              {direction > 0 ? '+' : '−'}
              {step}
            </Button>
          )
        }),
      )}
    </div>
  )
}
