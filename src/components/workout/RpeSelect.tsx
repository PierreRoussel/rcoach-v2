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
  disabled?: boolean
  variant?: 'default' | 'inline'
  rowState?: SetRowState
  onChange: (value: RpeValue) => void
}

export function RpeSelect({
  value,
  disabled,
  variant = 'default',
  rowState = 'todo',
  onChange,
}: RpeSelectProps) {
  const selectedValue = isRpeValue(value) ? String(value) : undefined
  const isInline = variant === 'inline'

  return (
    <Select
      value={selectedValue}
      disabled={disabled}
      onValueChange={(next) => onChange(Number(next) as RpeValue)}
    >
      <SelectTrigger
        size="sm"
        className={cn(
          'shrink-0 justify-center font-data tabular-nums [&>svg]:hidden',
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
}
