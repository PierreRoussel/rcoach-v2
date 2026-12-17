import { Check } from 'lucide-react'
import { forwardRef, useState, type ComponentType, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

type ChoiceCardProps = {
  label: string
  hint?: string
  icon?: ComponentType<{ className?: string }>
  selected: boolean
  /** `checkbox` pour un groupe multi-choix, `radio` pour un choix unique. */
  role: 'radio' | 'checkbox'
  /** Raccourci clavier affiché (1–9), masqué une fois sélectionné et sur mobile. */
  shortcut?: number
  onToggle: () => void
  className?: string
  tabIndex?: number
  trailing?: ReactNode
}

/**
 * Carte de choix (onboarding) : fond `surface`, rayon 20, contour fin ; sélection =
 * bordure + fond accent (pas de glissement), léger scale 0.98→1 et coche 150 ms.
 */
export const ChoiceCard = forwardRef<HTMLButtonElement, ChoiceCardProps>(function ChoiceCard(
  { label, hint, icon: Icon, selected, role, shortcut, onToggle, className, tabIndex, trailing },
  ref,
) {
  const [popping, setPopping] = useState(false)
  return (
    <button
      ref={ref}
      type="button"
      role={role}
      aria-checked={selected}
      tabIndex={tabIndex}
      data-selected={selected || undefined}
      onClick={() => {
        setPopping(true)
        onToggle()
      }}
      onAnimationEnd={() => setPopping(false)}
      className={cn(
        'relative flex min-h-[58px] w-full items-center gap-3.5 rounded-[20px] bg-surface px-3.5 py-3 text-left text-[15px] font-semibold text-foreground sm:min-h-16 sm:px-4 sm:py-3.5',
        'shadow-[inset_0_0_0_1px_var(--line)] transition-[box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[inset_0_0_0_1px_var(--line-strong)]',
        'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
        selected &&
          'bg-soft-accent shadow-[inset_0_0_0_1.5px_var(--brand-accent)] hover:shadow-[inset_0_0_0_1.5px_var(--brand-accent)]',
        popping && 'ob-pop',
        className,
      )}
    >
      {Icon ? (
        <span
          className={cn(
            'grid size-9 flex-none place-items-center rounded-[12px] bg-surface2 text-text2 transition-colors duration-200',
            selected && 'bg-accent-fill text-cta-fg',
          )}
          aria-hidden
        >
          <Icon className="size-[18px]" />
        </span>
      ) : null}
      <span className="min-w-0 flex-1 pr-7">
        {label}
        {hint ? (
          <small className="mt-px block text-[13px] font-medium text-text3">{hint}</small>
        ) : null}
      </span>
      {trailing}
      {shortcut != null && shortcut <= 9 ? (
        <span
          aria-hidden
          className={cn(
            'absolute top-1/2 right-3.5 hidden size-5 -translate-y-1/2 place-items-center rounded-[6px] text-[11px] font-bold text-text3 shadow-[inset_0_0_0_1px_var(--line)] transition-opacity duration-150 sm:grid',
            selected && 'opacity-0',
          )}
        >
          {shortcut}
        </span>
      ) : null}
      <span
        aria-hidden
        className={cn(
          'absolute top-1/2 right-3.5 -mt-[11px] grid size-[22px] place-items-center rounded-full bg-foreground text-background transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]',
          selected ? 'scale-100 opacity-100' : 'scale-60 opacity-0',
        )}
      >
        <Check className="size-[13px]" strokeWidth={3} />
      </span>
    </button>
  )
})
