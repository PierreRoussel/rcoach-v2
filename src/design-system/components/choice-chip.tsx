import { Check } from 'lucide-react'
import { forwardRef } from 'react'

import { cn } from '@/lib/utils'

type ChoiceChipProps = {
  label: string
  selected: boolean
  role: 'radio' | 'checkbox'
  onToggle: () => void
  className?: string
  tabIndex?: number
}

/** Puce de choix (h44, pilule) : sélection = aplat `foreground` + mini coche. */
export const ChoiceChip = forwardRef<HTMLButtonElement, ChoiceChipProps>(function ChoiceChip(
  { label, selected, role, onToggle, className, tabIndex },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      role={role}
      aria-checked={selected}
      tabIndex={tabIndex}
      onClick={onToggle}
      className={cn(
        'inline-flex h-11 items-center justify-center gap-2 rounded-full bg-surface px-[18px] text-[15px] font-semibold whitespace-nowrap text-foreground',
        'shadow-[inset_0_0_0_1px_var(--line)] transition-[background-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[inset_0_0_0_1px_var(--line-strong)]',
        'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
        selected && 'bg-foreground text-background shadow-none hover:shadow-none',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'inline-grid overflow-hidden transition-[width] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]',
          selected ? 'w-3.5' : 'w-0',
        )}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      {label}
    </button>
  )
})
