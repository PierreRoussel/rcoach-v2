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

  const selectControl = (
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
        <SelectValue placeholder={isInline ? '—' : 'RPE'} />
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

  if (!ghostLabel) {
    return selectControl
  }

  return (
    <div className="relative shrink-0">
      <span
        className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center font-data text-[13px] font-bold tabular-nums text-sage/50"
        aria-hidden
      >
        {ghostLabel}
      </span>
      <div className="relative z-10">{selectControl}</div>
    </div>
  )
}
