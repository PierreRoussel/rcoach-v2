import { Link } from '@tanstack/react-router'
import { Check, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

import type { NextStep } from '@/lib/coach/coach-onboarding'
import { cn } from '@/lib/utils'

/**
 * Liste numérotée des prochaines étapes (fin d'onboarding coach, dashboard coach,
 * « Premiers pas » de l'accueil athlète). Une étape `done` affiche une coche sage ;
 * la première étape restante porte `aria-current="step"`.
 */
export function NextStepsList({
  steps,
  linked = false,
  animated = false,
  renderAside,
  className,
  testId = 'coach-next-steps',
  tone = 'surface',
}: {
  steps: NextStep[]
  /** Chaque étape devient un lien vers l'action. */
  linked?: boolean
  animated?: boolean
  /** Élément à droite de l'étape, hors du lien (ex. lien d'aide). */
  renderAside?: (step: NextStep) => ReactNode
  className?: string
  testId?: string
  /** `surface2` quand la liste est posée dans une carte `surface`. */
  tone?: 'surface' | 'surface2'
}) {
  const currentId = steps.find((step) => !step.done)?.id
  return (
    <ol className={cn('grid gap-2.5', className)} data-testid={testId}>
      {steps.map((step, index) => {
        const isCurrent = step.id === currentId
        const body = (
          <>
            {step.done ? (
              <span
                className="grid size-7 flex-none place-items-center rounded-full bg-sage text-bg animate-in zoom-in-50 fade-in duration-300 motion-reduce:animate-none"
                aria-hidden
              >
                <Check className="size-4" strokeWidth={2.75} />
              </span>
            ) : (
              <span
                className={cn(
                  'grid size-7 flex-none place-items-center rounded-full text-[13px] font-extrabold text-text2',
                  tone === 'surface2' ? 'bg-surface' : 'bg-surface2',
                  isCurrent && 'bg-foreground text-background',
                )}
                aria-hidden
              >
                {index + 1}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <b className={cn('block text-[15.5px]', step.done && 'text-text2')}>
                {step.title}
                {step.done ? <span className="sr-only"> (fait)</span> : null}
              </b>
              <span className="block text-[13.5px] leading-snug text-text2">{step.description}</span>
            </div>
            {step.why && !step.done ? (
              <em className="hidden rounded-full bg-soft-accent px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-brand-accent not-italic sm:inline">
                {step.why}
              </em>
            ) : null}
            {linked && !step.done ? (
              <ChevronRight className="size-4 flex-none text-text3" aria-hidden />
            ) : null}
          </>
        )
        const itemClass = cn(
          'flex min-w-0 flex-1 items-center gap-3.5 rounded-[20px] px-[18px] py-4 transition-colors duration-300',
          step.done ? 'bg-sage/10' : tone === 'surface2' ? 'bg-surface2' : 'bg-surface',
        )
        const aside = renderAside?.(step)
        return (
          <li
            key={step.id}
            className={cn(animated && 'ob-step', aside ? 'flex items-center gap-2' : undefined)}
            style={animated ? { animationDelay: `${200 + index * 40}ms` } : undefined}
            data-done={step.done ? 'true' : undefined}
            aria-current={isCurrent && steps.some((s) => s.done !== undefined) ? 'step' : undefined}
          >
            {linked ? (
              <Link
                to={step.to}
                search={step.search as never}
                className={cn(
                  itemClass,
                  tone === 'surface2' ? 'hover:bg-line' : 'hover:bg-surface2',
                  'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
                  step.done && 'hover:bg-sage/15',
                )}
              >
                {body}
              </Link>
            ) : (
              <div className={itemClass}>{body}</div>
            )}
            {aside}
          </li>
        )
      })}
    </ol>
  )
}
