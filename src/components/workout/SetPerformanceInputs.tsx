import { Input } from '@/components/ui/input'
import { RepsSelect } from '@/components/workout/RepsSelect'
import { inlineSetFieldClass, type SetRowState } from '@/components/workout/set-row-state'
import { cn } from '@/lib/utils'
import {
  formatDurationInput,
  parseDurationInput,
} from '@/lib/workout/parse-duration-input'
import type { ExerciseKind } from '@/lib/workout/progressive-overload'

export type SetPerformanceValues = {
  weightKg?: number | null
  reps?: number | null
  durationSeconds?: number | null
}

type SetPerformanceInputsProps = {
  kind: ExerciseKind
  values: SetPerformanceValues
  disabled?: boolean
  variant?: 'default' | 'inline'
  /** Style de ligne (variante inline uniquement). */
  rowState?: SetRowState
  onChange: (patch: Partial<SetPerformanceValues>) => void
  onFieldFocus?: (field: keyof SetPerformanceValues) => void
  onFieldBlur?: (field: keyof SetPerformanceValues, value: number | null) => void
  className?: string
}

const defaultFieldClass =
  'h-9 min-w-0 flex-1 basis-0 px-2 text-center text-sm font-data'

function fieldClass(
  variant: 'default' | 'inline',
  rowState: SetRowState,
  className?: string,
) {
  return cn(
    variant === 'inline' ? inlineSetFieldClass(rowState) : defaultFieldClass,
    className,
  )
}

export function getSetPerformanceColumnLabels(kind: ExerciseKind): string[] {
  switch (kind) {
    case 'bodyweight':
    case 'band':
      return ['reps']
    case 'timed':
    case 'cardio':
      return ['durée (s)']
    case 'loaded_timed':
      return ['kg', 'durée (s)']
    default:
      return ['kg', 'reps']
  }
}

export function SetPerformanceInputs({
  kind,
  values,
  disabled = false,
  variant = 'default',
  rowState = 'todo',
  onChange,
  onFieldFocus,
  onFieldBlur,
  className,
}: SetPerformanceInputsProps) {
  const isInline = variant === 'inline'

  const durationInput = (
    <Input
      inputMode="numeric"
      placeholder="30"
      value={formatDurationInput(values.durationSeconds)}
      disabled={disabled}
      className={fieldClass(variant, rowState, className)}
      onFocus={() => onFieldFocus?.('durationSeconds')}
      onChange={(event) => {
        const parsed = parseDurationInput(event.target.value)
        onChange({ durationSeconds: parsed })
      }}
      onBlur={(event) => {
        const parsed = parseDurationInput(event.target.value)
        if (parsed != null) {
          onChange({ durationSeconds: parsed })
        }
        onFieldBlur?.('durationSeconds', parsed)
      }}
    />
  )

  if (kind === 'timed' || kind === 'cardio') {
    return durationInput
  }

  if (kind === 'bodyweight' || kind === 'band') {
    return (
      <RepsSelect
        value={values.reps}
        disabled={disabled}
        variant={variant}
        rowState={rowState}
        onChange={(reps) => onChange({ reps })}
      />
    )
  }

  const weightInput = (
    <Input
      inputMode="decimal"
      placeholder={isInline ? '—' : 'kg'}
      value={values.weightKg ?? ''}
      disabled={disabled}
      className={fieldClass(variant, rowState, className)}
      onFocus={() => onFieldFocus?.('weightKg')}
      onChange={(event) =>
        onChange({
          weightKg: event.target.value ? Number(event.target.value) : null,
        })
      }
      onBlur={(event) =>
        onFieldBlur?.(
          'weightKg',
          event.target.value ? Number(event.target.value) : null,
        )
      }
    />
  )

  const fields =
    kind === 'loaded_timed' ? (
      <>
        {weightInput}
        {durationInput}
      </>
    ) : (
      <>
        {weightInput}
        <RepsSelect
          value={values.reps}
          disabled={disabled}
          variant={variant}
          rowState={rowState}
          onChange={(reps) => onChange({ reps })}
        />
      </>
    )

  if (!isInline) {
    return fields
  }

  return <div className="contents">{fields}</div>
}
