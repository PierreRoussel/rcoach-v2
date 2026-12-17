import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import type { NextStep } from '@/lib/coach/coach-onboarding'
import { cn } from '@/lib/utils'

/** Liste numérotée des prochaines étapes (fin d'onboarding + état vide du dashboard). */
export function NextStepsList({
  steps,
  linked = false,
  animated = false,
  className,
}: {
  steps: NextStep[]
  /** Chaque étape devient un lien vers l'action. */
  linked?: boolean
  animated?: boolean
  className?: string
}) {
  return (
    <ol className={cn('grid gap-2.5', className)} data-testid="coach-next-steps">
      {steps.map((step, index) => {
        const body = (
          <>
            <span
              className={cn(
                'grid size-7 flex-none place-items-center rounded-full bg-surface2 text-[13px] font-extrabold text-text2',
                index === 0 && 'bg-foreground text-background',
              )}
              aria-hidden
            >
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-[15.5px]">{step.title}</b>
              <span className="block text-[13.5px] leading-snug text-text2">{step.description}</span>
            </div>
            {step.why ? (
              <em className="hidden rounded-full bg-soft-accent px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-brand-accent not-italic sm:inline">
                {step.why}
              </em>
            ) : null}
            {linked ? <ChevronRight className="size-4 flex-none text-text3" aria-hidden /> : null}
          </>
        )
        const itemClass =
          'flex items-center gap-3.5 rounded-[20px] bg-surface px-[18px] py-4 shadow-[inset_0_0_0_1px_var(--line)]'
        return (
          <li
            key={step.id}
            className={animated ? 'ob-step' : undefined}
            style={animated ? { animationDelay: `${200 + index * 40}ms` } : undefined}
          >
            {linked ? (
              <Link
                to={step.to}
                className={cn(
                  itemClass,
                  'transition-shadow hover:shadow-[inset_0_0_0_1px_var(--line-strong)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
                )}
              >
                {body}
              </Link>
            ) : (
              <div className={itemClass}>{body}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
