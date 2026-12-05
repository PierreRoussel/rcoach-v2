import { CircleCheckBig } from 'lucide-react'

import { cn } from '@/lib/utils'
import { WORKOUT_FAB_BOTTOM_OFFSET } from '@/lib/workout/fab-layout'

type ActiveWorkoutFinishFabProps = {
  disabled?: boolean
  subtitle?: string
  onFinish: () => void
}

export function ActiveWorkoutFinishFab({
  disabled = false,
  subtitle = 'Toutes les séries sont validées',
  onFinish,
}: ActiveWorkoutFinishFabProps) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 px-4"
      style={{ bottom: WORKOUT_FAB_BOTTOM_OFFSET }}
    >
      <div className="pointer-events-auto mx-auto flex max-w-lg justify-center">
        <button
          type="button"
          disabled={disabled}
          aria-label="Terminer la séance"
          onClick={onFinish}
          className={cn(
            'flex min-h-14 min-w-[min(100%,17.5rem)] max-w-full items-center gap-3 rounded-[28px] bg-cta px-5 py-2.5 text-cta-fg',
            'transition-transform active:scale-[0.97] disabled:pointer-events-none disabled:opacity-60 motion-reduce:active:scale-100',
            'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
          )}
        >
          <CircleCheckBig className="size-5 shrink-0" aria-hidden />

          <span className="min-w-0 flex-1 text-left">
            <span className="block text-base font-bold leading-tight">
              Terminer la séance
            </span>
            <span className="mt-0.5 block text-[11px] font-medium">{subtitle}</span>
          </span>
        </button>
      </div>
    </div>
  )
}
