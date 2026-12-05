import { Square } from 'lucide-react'

import { SAFE_AREA_BOTTOM } from '@/lib/workout/fab-layout'
import { cn } from '@/lib/utils'

type HoldTimerBarProps = {
  holdSecondsLeft: number
  holdTargetSeconds: number
  exerciseLabel: string | null
  onStop: () => void
  className?: string
}

/** Dock de maintien collé au bas de l'écran, même gabarit que RestTimerBar. */
export function HoldTimerBar({
  holdSecondsLeft,
  holdTargetSeconds,
  exerciseLabel,
  onStop,
  className,
}: HoldTimerBarProps) {
  const progress =
    holdTargetSeconds > 0
      ? Math.min(100, ((holdTargetSeconds - holdSecondsLeft) / holdTargetSeconds) * 100)
      : 100

  return (
    <div
      role="region"
      aria-label="Temps de maintien"
      className={cn('fixed inset-x-0 bottom-0 z-50', className)}
    >
      <div
        className="mx-auto flex max-w-lg flex-col gap-3 rounded-t-[20px] border-t border-line bg-surface px-5 pt-3.5"
        style={{ paddingBottom: `calc(24px + ${SAFE_AREA_BOTTOM})` }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground">Maintien</p>
            {exerciseLabel ? (
              <p className="truncate text-[13px] text-text2">{exerciseLabel}</p>
            ) : null}
          </div>
          <p className="shrink-0 whitespace-nowrap text-4xl font-bold leading-none tracking-[-0.02em] tabular-nums text-brand-accent">
            {holdSecondsLeft}&nbsp;s
          </p>
        </div>

        <div
          role="progressbar"
          aria-label="Progression du maintien"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          className="h-1.5 rounded-[3px] bg-surface2"
        >
          <div
            className="h-full rounded-[3px] bg-accent-ui transition-[width] duration-1000 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>

        <button
          type="button"
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-[28px] bg-cta text-base font-bold text-cta-fg transition-transform outline-none active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
          onClick={onStop}
        >
          <Square className="size-3.5" aria-hidden />
          Stop
        </button>
      </div>
    </div>
  )
}
