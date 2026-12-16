import type { ReactNode } from 'react'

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
  /** Cibles affichées en petit sous la colonne concernée (« 8–12 », « 75 % 1RM »). */
  hints?: { weightKg?: string | null; reps?: string | null }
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
  hints,
}: SetPerformanceInputsProps) {
  const isInline = variant === 'inline'

  /** Place la cible sous le champ sans décaler l'alignement vertical de la ligne. */
  function withHint(node: ReactNode, hint: string | null | undefined, testId: string) {
    if (!hint) {
      return node
    }
    return (
      <div className={cn('relative flex min-w-0', !isInline && 'flex-1 basis-0')}>
        {node}
        <span
          className="pointer-events-none absolute inset-x-0 top-full mt-0.5 truncate text-center font-data text-[11px] font-semibold leading-none text-text3"
          data-testid={testId}
        >
          {hint}
        </span>
      </div>
    )
  }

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
    return withHint(
      <RepsSelect
        value={values.reps}
        disabled={disabled}
        variant={variant}
        rowState={rowState}
        onChange={(reps) => onChange({ reps })}
      />,
      hints?.reps,
      'set-target-reps',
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
        {withHint(weightInput, hints?.weightKg, 'set-target-weight')}
        {durationInput}
      </>
    ) : (
      <>
        {withHint(weightInput, hints?.weightKg, 'set-target-weight')}
        {withHint(
          <RepsSelect
            value={values.reps}
            disabled={disabled}
            variant={variant}
            rowState={rowState}
            onChange={(reps) => onChange({ reps })}
          />,
          hints?.reps,
          'set-target-reps',
        )}
      </>
    )

  if (!isInline) {
    return fields
  }

  return <div className="contents">{fields}</div>
}
