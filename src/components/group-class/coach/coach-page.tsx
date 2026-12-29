import type { ReactNode } from 'react'

import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { BackLink } from '@/components/group-class/class-ui'
import { ListSkeleton, PageHeader, QueryErrorState } from '@/design-system'
import { describeCoachError } from '@/lib/group-class/errors'
import { cn } from '@/lib/utils'

/** En-tête commun : retour, titre, actions (en bas de l'écran sur mobile). */
export function CoachClassPage({
  back,
  title,
  eyebrow = 'Coach',
  description,
  documentTitle,
  actions,
  dock,
  children,
  className,
}: {
  back: ReactNode
  title: string
  eyebrow?: string
  description?: string
  documentTitle?: string
  /** Boutons à droite du titre, ordinateur seulement. */
  actions?: ReactNode
  /** Action principale, ancrée au-dessus de la navigation sur mobile. */
  dock?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('mx-auto flex w-full max-w-[1400px] flex-col gap-4', className)}>
      <CoachPageTitle title={documentTitle ?? title} />
      {back}
      <div className="flex items-end justify-between gap-4">
        <PageHeader eyebrow={eyebrow} title={title} description={description} className="min-w-0" />
        {actions ? <div className="hidden shrink-0 items-center gap-2 md:flex">{actions}</div> : null}
      </div>
      {children}
      {dock ? (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 bg-background px-4 py-3 md:hidden">
          {dock}
        </div>
      ) : null}
    </div>
  )
}

export const ClassesBack = () => <BackLink to="/coach/classes" label="Cours" />

export function CoachClassLoading({ label }: { label: string }) {
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4">
      <ClassesBack />
      <ListSkeleton rows={4} label={label} />
    </div>
  )
}

export function CoachClassError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4">
      <ClassesBack />
      <QueryErrorState error={error} onRetry={onRetry} fallbackMessage={describeCoachError(error)} />
    </div>
  )
}
