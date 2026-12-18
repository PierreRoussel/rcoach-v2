import { useState, type ReactNode } from 'react'

import { Input } from '@/components/ui/input'
import { RepsSelect } from '@/components/workout/RepsSelect'
import { inlineSetFieldClass, type SetRowState } from '@/components/workout/set-row-state'
import { cn } from '@/lib/utils'
import {
  formatDurationInput,
  parseDurationInput,
} from '@/lib/workout/parse-duration-input'
import type { ExerciseKind } from '@/lib/workout/progressive-overload'
import { boundDurationSeconds, parseWeightInput } from '@/lib/workout/set-input-bounds'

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
  /** Numéro de série : nomme chaque champ pour les lecteurs d'écran (« Charge (kg), série 2 »). */
  setNumber?: number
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

/** RS-P1-06 : message d'erreur inline, positionné sous le champ sans décaler la ligne. */
function FieldError({ message, testId }: { message: string | null; testId: string }) {
  if (!message) return null
  return (
    <span
      role="alert"
      className="pointer-events-none absolute inset-x-0 top-full z-10 mt-0.5 text-center text-[11px] font-semibold leading-tight text-destructive"
      data-testid={testId}
    >
      {message}
    </span>
  )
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
  setNumber,
}: SetPerformanceInputsProps) {
  const isInline = variant === 'inline'
  const setSuffix = setNumber != null ? `, série ${setNumber}` : ''
  const [durationError, setDurationError] = useState<string | null>(null)
  const [weightError, setWeightError] = useState<string | null>(null)
  // Texte en cours de saisie (« 82, » / « 80. ») : la valeur enregistrée reste un nombre.
  const [weightDraft, setWeightDraft] = useState<string | null>(null)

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
    <div className={cn('relative flex min-w-0', !isInline && 'flex-1 basis-0')}>
      <Input
        inputMode="numeric"
        enterKeyHint="done"
        aria-label={`Durée (secondes)${setSuffix}`}
        placeholder="30"
        value={formatDurationInput(values.durationSeconds)}
        disabled={disabled}
        aria-invalid={durationError ? true : undefined}
        className={cn(fieldClass(variant, rowState, className), durationError && 'border-destructive')}
        onFocus={() => onFieldFocus?.('durationSeconds')}
        onChange={(event) => {
          const bounded = boundDurationSeconds(parseDurationInput(event.target.value))
          setDurationError(bounded.error)
          if (!bounded.error) onChange({ durationSeconds: bounded.value })
        }}
        onBlur={(event) => {
          const bounded = boundDurationSeconds(parseDurationInput(event.target.value))
          if (bounded.value != null) {
            onChange({ durationSeconds: bounded.value })
          }
          setDurationError(null)
          onFieldBlur?.('durationSeconds', bounded.value ?? values.durationSeconds ?? null)
        }}
      />
      <FieldError message={durationError} testId="set-duration-error" />
    </div>
  )

  if (kind === 'timed' || kind === 'cardio') {
    return durationInput
  }

  if (kind === 'bodyweight' || kind === 'band') {
    return withHint(
      <RepsSelect
        value={values.reps}
        ariaLabel={`Choisir le nombre de répétitions${setSuffix}`}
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
    <div className={cn('relative flex min-w-0', !isInline && 'flex-1 basis-0')}>
      <Input
        inputMode="decimal"
        enterKeyHint="done"
        aria-label={`Charge (kg)${setSuffix}`}
        placeholder={isInline ? '—' : 'kg'}
        value={weightDraft ?? values.weightKg ?? ''}
        disabled={disabled}
        aria-invalid={weightError ? true : undefined}
        className={cn(fieldClass(variant, rowState, className), weightError && 'border-destructive')}
        onFocus={() => onFieldFocus?.('weightKg')}
        onChange={(event) => {
          const parsed = parseWeightInput(event.target.value)
          setWeightDraft(event.target.value)
          setWeightError(parsed.error)
          if (!parsed.error) onChange({ weightKg: parsed.value })
        }}
        onBlur={() => {
          // Valeur invalide abandonnée : le champ réaffiche la valeur enregistrée.
          setWeightDraft(null)
          setWeightError(null)
          onFieldBlur?.('weightKg', values.weightKg ?? null)
        }}
      />
      <FieldError message={weightError} testId="set-weight-error" />
    </div>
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
            ariaLabel={`Choisir le nombre de répétitions${setSuffix}`}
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
