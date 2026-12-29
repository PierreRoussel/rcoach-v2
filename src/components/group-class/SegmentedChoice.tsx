import { cn } from '@/lib/utils'

export function SegmentedChoice<T extends string>({
  label,
  value,
  options,
  onChange,
  onPage = false,
}: {
  label: string
  value: T
  options: ReadonlyArray<{ value: T; label: string }>
  onChange: (value: T) => void
  /** Posé sur le fond de page plutôt que dans une carte. */
  onPage?: boolean
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'grid auto-cols-fr grid-flow-col gap-1 rounded-2xl p-1',
        onPage ? 'bg-surface' : 'bg-surface2',
      )}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-11 rounded-[14px] px-2 text-sm font-semibold outline-none focus-visible:outline-3 focus-visible:outline-focus',
            value === option.value && (onPage ? 'bg-surface2 font-bold' : 'bg-surface font-bold'),
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
