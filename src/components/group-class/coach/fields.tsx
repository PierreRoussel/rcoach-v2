import { Link2, Radio, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { ChoiceChip } from '@/design-system'
import { FieldError } from '@/components/ui/field-error'
import { NativeSelect } from '@/components/ui/native-select'
import { WEEKDAYS } from '@/lib/group-class/recurrence'
import { LEVEL_LABELS } from '@/lib/group-class/labels'
import type { GroupClassLevel, LiveRight } from '@/lib/group-class/types'
import { cn } from '@/lib/utils'

export function Field({
  id,
  label,
  optional = false,
  hint,
  error,
  children,
  className,
}: {
  id: string
  label: string
  optional?: boolean
  hint?: ReactNode
  error?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
        {optional ? <span className="ml-1.5 text-[13px] font-normal text-text2">facultatif</span> : null}
      </label>
      {children}
      {error ? (
        <FieldError fieldId={id} className="text-[13px] font-semibold">
          {error}
        </FieldError>
      ) : hint ? (
        <p className="text-[13px] text-text2">{hint}</p>
      ) : null}
    </div>
  )
}

export function ClassSelect({ className, ...props }: React.ComponentProps<typeof NativeSelect>) {
  return (
    <NativeSelect
      className={cn('h-[52px] rounded-2xl bg-surface px-3.5 text-base font-semibold', className)}
      {...props}
    />
  )
}

/** Choix unique dont chaque option s'explique en une ligne. */
export function OptionCards<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: ReadonlyArray<{ value: T; title: string; text: string; icon?: LucideIcon; disabled?: boolean }>
  onChange: (value: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2.5">
      {options.map(({ icon: Icon, ...option }) => {
        const selected = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex items-start gap-3 rounded-2xl border-2 border-transparent bg-surface2 px-4 py-3.5 text-left outline-none focus-visible:outline-3 focus-visible:outline-focus',
              selected && 'border-accent-ui',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-line-strong',
                selected && 'border-accent-ui',
              )}
            >
              {selected ? <span className="size-2.5 rounded-full bg-accent-ui" /> : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn('block text-[15px] font-bold', option.disabled && 'text-text2')}>{option.title}</span>
              <span className="block text-[13px] text-text2">{option.text}</span>
            </span>
            {Icon ? <Icon className="size-5 shrink-0 text-accent-ui" aria-hidden /> : null}
          </button>
        )
      })}
    </div>
  )
}

/** Live RCoach, ou lien du coach. Tant que le live n'est pas ouvert, seul le lien existe. */
export function LiveChoice({
  live,
  right,
  onChange,
}: {
  live: boolean
  right: LiveRight | undefined
  onChange: (live: boolean) => void
}) {
  if (!live && right !== 'ok' && right !== 'subscription_required') return null
  const locked = !live && right === 'subscription_required'
  return (
    <OptionCards
      label="Visio"
      value={live ? 'live' : 'url'}
      options={[
        {
          value: 'live',
          title: 'Live dans RCoach',
          text: locked ? 'Inclus dans l’abonnement Coach Pro.' : 'Rien à installer. Les présents sont notés seuls.',
          icon: Radio,
          disabled: locked,
        },
        { value: 'url', title: 'Mon propre lien', text: 'Zoom, Meet ou autre.', icon: Link2 },
      ]}
      onChange={(value) => onChange(value === 'live')}
    />
  )
}

export function LevelChoice({
  value,
  onChange,
}: {
  value: GroupClassLevel | null
  onChange: (value: GroupClassLevel | null) => void
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-semibold">
        Niveau <span className="text-[13px] font-normal text-text2">facultatif</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(LEVEL_LABELS) as GroupClassLevel[]).map((level) => (
          <ChoiceChip
            key={level}
            role="checkbox"
            label={LEVEL_LABELS[level]}
            selected={value === level}
            onToggle={() => onChange(value === level ? null : level)}
          />
        ))}
      </div>
    </fieldset>
  )
}

export function WeekdayChoice({
  value,
  onChange,
  error,
}: {
  value: number[]
  onChange: (value: number[]) => void
  error?: string
}) {
  return (
    <fieldset aria-describedby={error ? 'weekdays-error' : undefined}>
      <legend className="mb-1.5 text-sm font-semibold">Jours</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {WEEKDAYS.map(({ day, short, label }) => {
          const selected = value.includes(day)
          return (
            <button
              key={day}
              type="button"
              aria-pressed={selected}
              onClick={() =>
                onChange(selected ? value.filter((other) => other !== day) : [...value, day].sort())
              }
              className={cn(
                'min-h-11 rounded-full bg-surface2 text-sm font-semibold outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
                selected && 'bg-foreground text-background',
              )}
            >
              <span aria-hidden>{short}</span>
              <span className="sr-only">{label}</span>
            </button>
          )
        })}
      </div>
      {error ? (
        <FieldError fieldId="weekdays" className="mt-1.5 text-[13px] font-semibold">
          {error}
        </FieldError>
      ) : null}
    </fieldset>
  )
}
