import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  formatRpeDisplay,
  isRpeValue,
  RPE_VALUES,
  type RpeValue,
} from '@/lib/workout/rpe-values'
import { inlineSetFieldClass, type SetRowState } from '@/components/workout/set-row-state'
import { cn } from '@/lib/utils'

export { RPE_VALUES, type RpeValue } from '@/lib/workout/rpe-values'

type RpeSelectProps = {
  value: number | null | undefined
  ghostTargetRpe?: number | null
  disabled?: boolean
  variant?: 'default' | 'inline'
  rowState?: SetRowState
  onChange: (value: RpeValue) => void
}

export function RpeSelect({
  value,
  ghostTargetRpe,
  disabled,
  variant = 'default',
  rowState = 'todo',
  onChange,
}: RpeSelectProps) {
  const selectedValue = isRpeValue(value) ? String(value) : undefined
  const isInline = variant === 'inline'
  const ghostLabel =
    ghostTargetRpe != null && !Number.isNaN(ghostTargetRpe)
      ? formatRpeDisplay(ghostTargetRpe)
      : null

  // RPE cible en filigrane : rendu comme placeholder du trigger (et non en calque
  // dessous), sinon le fond opaque de la ligne active et le « — » le masquaient.
  return (
    <Select
      value={selectedValue}
      disabled={disabled}
      onValueChange={(next) => onChange(Number(next) as RpeValue)}
    >
      <SelectTrigger
        size="sm"
        className={cn(
          'relative shrink-0 justify-center font-data tabular-nums [&>svg]:hidden',
          isInline
            ? cn(
                inlineSetFieldClass(rowState),
                'data-[size=sm]:h-11 gap-0 px-0 data-[placeholder]:text-text3',
              )
            : 'h-9 w-[3.25rem] px-1',
        )}
        aria-label="RPE"
      >
        <SelectValue
          placeholder={
            ghostLabel ? (
              <span
                className="font-semibold text-sage/60"
                data-testid="rpe-target-ghost"
                aria-label={`RPE cible ${ghostLabel}`}
              >
                {ghostLabel}
              </span>
            ) : isInline ? (
              '—'
            ) : (
              'RPE'
            )
          }
        />
      </SelectTrigger>
      <SelectContent>
        {RPE_VALUES.map((rpe) => (
          <SelectItem key={rpe} value={String(rpe)}>
            {formatRpeDisplay(rpe)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

}
