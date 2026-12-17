import { SAFE_AREA_BOTTOM } from '@/lib/workout/fab-layout'
import { cn } from '@/lib/utils'

type RestTimerBarProps = {
  restSecondsLeft: number
  restTargetSeconds: number
  nextStepLabel: string | null
  onAdjust: (deltaSeconds: number) => void
  onSkip: () => void
  className?: string
}

const dockButtonClass =
  'min-h-12 flex-1 rounded-3xl text-sm transition-transform active:scale-[0.97] motion-reduce:active:scale-100 outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus'

/** Dock de repos collé au bas de l'écran (au-dessus de la nav), maquette Séance sombre/lumière. */
export function RestTimerBar({
  restSecondsLeft,
  restTargetSeconds,
  nextStepLabel,
  onAdjust,
  onSkip,
  className,
}: RestTimerBarProps) {
  const progress =
    restTargetSeconds > 0
      ? Math.min(100, ((restTargetSeconds - restSecondsLeft) / restTargetSeconds) * 100)
      : 100

  return (
    <div
      role="region"
      aria-label="Temps de repos"
      className={cn('fixed inset-x-0 bottom-0 z-50', className)}
    >
      <div
        className="mx-auto flex max-w-lg flex-col gap-3 rounded-t-[20px] border-t border-line bg-surface px-5 pt-3.5"
        style={{ paddingBottom: `calc(24px + ${SAFE_AREA_BOTTOM})` }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground">Repos</p>
            {nextStepLabel ? (
              <p className="truncate text-[13px] text-text2">Ensuite : {nextStepLabel}</p>
            ) : null}
          </div>
          <p className="shrink-0 whitespace-nowrap text-4xl font-bold leading-none tracking-[-0.02em] tabular-nums text-brand-accent">
            {restSecondsLeft}&nbsp;s
          </p>
        </div>

        <div
          role="progressbar"
          aria-label="Progression du repos"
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

        <div className="flex gap-2.5">
          <button
            type="button"
            className={cn(
              dockButtonClass,
              'border border-line-strong bg-surface2 font-semibold text-foreground',
            )}
            onClick={() => onAdjust(-15)}
            aria-label="Retirer 15 secondes"
          >
            −15 s
          </button>
          <button
            type="button"
            className={cn(
              dockButtonClass,
              'border border-line-strong bg-surface2 font-semibold text-foreground',
            )}
            onClick={() => onAdjust(15)}
            aria-label="Ajouter 15 secondes"
          >
            +15 s
          </button>
          <button
            type="button"
            className={cn(dockButtonClass, 'bg-cta font-bold text-cta-fg')}
            onClick={onSkip}
            aria-label="Passer le repos"
          >
            Passer
          </button>
        </div>
      </div>
    </div>
  )
}
