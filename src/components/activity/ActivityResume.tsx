import { Link, useRouterState } from '@tanstack/react-router'
import { Play } from 'lucide-react'
import type { CSSProperties } from 'react'

import { activityFormat } from '@/components/activity/formats/registry'
import { Button } from '@/components/ui/button'
import { useActivitySeconds } from '@/hooks/useActivitySeconds'
import { useActivityStatus, useActivityStore } from '@/lib/activity/activity-store'
import { formatClock } from '@/lib/activity/format'
import { WORKOUT_FAB_BOTTOM_OFFSET } from '@/lib/workout/fab-layout'
import { cn } from '@/lib/utils'

const STATUS_LABEL = { running: 'Séance en cours', paused: 'En pause', finished: 'À enregistrer' } as const

/** Accueil : la séance en cours prend la place de la séance du jour. */
export function ActivityHomeHero() {
  const draft = useActivityStore((state) => state.draft)
  const status = useActivityStatus()
  const seconds = useActivitySeconds(draft)
  if (!draft || !status) return null
  return (
    <section
      className="flex flex-col gap-4 rounded-[20px] border-[1.5px] border-brand-accent bg-surface p-5"
      style={{ '--sport': activityFormat(draft.format).color } as CSSProperties}
    >
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-text2">
          <span className="size-2 rounded-full bg-(--sport)" aria-hidden />
          {STATUS_LABEL[status]}
        </p>
        <h1 className="mt-1.5 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">{draft.sportLabel}</h1>
      </div>
      <p className="text-[40px] font-bold leading-none tracking-[-0.02em]">{formatClock(seconds)}</p>
      <Button variant="pill" asChild>
        <Link to="/app/sport/live">
          <Play className="size-[18px] fill-current" aria-hidden />
          {status === 'finished' ? 'Terminer l’enregistrement' : 'Reprendre la séance'}
        </Link>
      </Button>
    </section>
  )
}

/** Partout ailleurs : un bouton flottant pour y revenir. */
export function ActivityResumeFab() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const draft = useActivityStore((state) => state.draft)
  const status = useActivityStatus()
  const seconds = useActivitySeconds(draft)
  const hidden =
    pathname === '/app' ||
    pathname === '/app/' ||
    pathname.startsWith('/app/sport') ||
    // Le bouton couvrirait « Démarrer », qui prévient déjà de la séance en cours.
    pathname.startsWith('/app/workout/active') ||
    pathname.startsWith('/app/diet/meals') ||
    pathname.startsWith('/app/diet/foods/new')
  if (!draft || !status || hidden) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 z-30 px-4" style={{ bottom: WORKOUT_FAB_BOTTOM_OFFSET }}>
      <div className="mx-auto flex max-w-lg justify-center">
        <Link
          to="/app/sport/live"
          data-testid="activity-resume-fab"
          className={cn(
            'pointer-events-auto flex min-h-14 min-w-[min(100%,17.5rem)] max-w-full items-center gap-3 rounded-[28px] bg-cta px-5 py-2.5 text-cta-fg no-underline',
            'transition-transform active:scale-[0.97] motion-reduce:active:scale-100',
            'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
          )}
        >
          <Play className="size-5 shrink-0 fill-current" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-bold leading-tight">
              {status === 'finished' ? 'Enregistrer' : 'Reprendre'}
            </span>
            <span className="mt-0.5 block truncate text-xs font-medium tabular-nums">
              {draft.sportLabel} · {formatClock(seconds)}
            </span>
          </span>
        </Link>
      </div>
    </div>
  )
}
