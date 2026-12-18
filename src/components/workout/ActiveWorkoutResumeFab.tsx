import { Link, useRouterState } from '@tanstack/react-router'
import { Play, Timer } from 'lucide-react'

import { useActiveWorkoutElapsed } from '@/hooks/useActiveWorkoutElapsed'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { WORKOUT_FAB_BOTTOM_OFFSET } from '@/lib/workout/fab-layout'
import { describeResumeFabStatus } from '@/lib/workout/resume-fab-status'
import { cn } from '@/lib/utils'

export function ActiveWorkoutResumeFab() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const startedAt = useActiveWorkoutStore((state) => state.startedAt)
  const title = useActiveWorkoutStore((state) => state.title)
  const elapsed = useActiveWorkoutElapsed(startedAt)
  // Décompte entretenu par ActiveWorkoutTimerDrivers (monté dans le layout hors écran séance).
  const isResting = useActiveWorkoutStore((state) => state.isResting)
  const restSecondsLeft = useActiveWorkoutStore((state) => state.restSecondsLeft)

  const isOnActiveWorkoutPage = pathname.startsWith('/app/workout/active')
  const isHome =
    pathname === '/app' || pathname === '/app/'
  // Pages with their own primary champagne CTA — avoid stacking two pill actions.
  const hasOwnPrimaryCta =
    isHome ||
    pathname.startsWith('/app/diet/meals') ||
    pathname.startsWith('/app/diet/foods/new')

  if (!startedAt || isOnActiveWorkoutPage || hasOwnPrimaryCta) {
    return null
  }

  const sessionLabel = title.trim() || 'Séance en cours'
  const status = describeResumeFabStatus({ sessionLabel, elapsed, isResting, restSecondsLeft })

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 px-4"
      style={{ bottom: WORKOUT_FAB_BOTTOM_OFFSET }}
    >
      <div className="pointer-events-auto mx-auto flex max-w-lg justify-center">
        <Link
          to="/app/workout/active"
          aria-label={status.ariaLabel}
          data-testid="active-workout-resume-fab"
          className={cn(
            'flex min-h-14 min-w-[min(100%,17.5rem)] max-w-full items-center gap-3 rounded-[28px] bg-cta px-5 py-2.5 text-cta-fg no-underline',
            'transition-transform active:scale-[0.97] motion-reduce:active:scale-100',
            'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
          )}
        >
          {status.resting ? (
            <Timer className="size-5 shrink-0" aria-hidden />
          ) : (
            <Play className="size-5 shrink-0 fill-current" aria-hidden />
          )}

          <span className="min-w-0 flex-1 text-left">
            <span className="block text-base font-bold leading-tight">Reprendre</span>
            <span className="mt-0.5 block truncate text-[11px] font-medium">
              {sessionLabel}
              {status.detail ? (
                <>
                  {' '}
                  ·{' '}
                  <span
                    className={cn('tabular-nums', status.resting && 'font-bold')}
                    data-testid="active-workout-resume-detail"
                  >
                    {status.detail}
                  </span>
                </>
              ) : null}
            </span>
          </span>
        </Link>
      </div>
    </div>
  )
}
