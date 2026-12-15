import { useEffect } from 'react'
import { Check, Sparkles } from 'lucide-react'

import { WorkoutStreakIcon } from '@/components/schedule/WorkoutStreakIcon'
import { Button } from '@/components/ui/button'
import type { WorkoutCelebrationKind } from '@/lib/workout/workout-celebration'

type WorkoutCelebrationOverlayProps = {
  open: boolean
  variant: WorkoutCelebrationKind
  weeklyStreak?: number
  onClose: () => void
}

const COPY: Record<
  WorkoutCelebrationKind,
  { eyebrow: string; title: string; description: string }
> = {
  planned: {
    eyebrow: 'Séance du jour validée',
    title: 'Plan respecté !',
    description:
      'Vous avez suivi votre planification — bravo pour cette régularité.',
  },
  weekly_streak: {
    eyebrow: 'Première séance de la semaine',
    title: 'Semaine lancée !',
    description:
      'Votre série hebdomadaire progresse. Continuez sur cette lancée !',
  },
}

const TWINKLES = [
  { left: '78%', top: '6%', size: 22, delay: '0s' },
  { left: '2%', top: '62%', size: 16, delay: '0.7s' },
  { left: '86%', top: '74%', size: 12, delay: '1.2s' },
] as const

export function WorkoutCelebrationOverlay({
  open,
  variant,
  weeklyStreak = 1,
  onClose,
}: WorkoutCelebrationOverlayProps) {
  const copy = COPY[variant]
  const isPlanned = variant === 'planned'

  useEffect(() => {
    if (!open) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) {
    return null
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-bg text-foreground animate-workout-celebration-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workout-celebration-title"
      aria-describedby="workout-celebration-description"
    >
      <div className="relative mx-auto flex h-full w-full max-w-lg flex-col px-5 pb-8 pt-10">
        <div className="relative mx-auto mt-[14%] flex size-[152px] items-center justify-center">
          <span
            className="pointer-events-none absolute inset-0 rounded-full border-[1.5px] border-dashed border-accent-ui"
            aria-hidden
          />
          <span
            className="cele-pulse pointer-events-none absolute inset-4 rounded-full border-2 border-accent-ui"
            aria-hidden
          />

          <div className="cele-pop relative flex size-[120px] items-center justify-center rounded-full bg-surface2">
            <div className="relative flex size-[92px] items-center justify-center rounded-full bg-surface text-accent-ui">
              {isPlanned ? (
                <Check className="size-11" strokeWidth={2.75} aria-hidden />
              ) : (
                <>
                  <WorkoutStreakIcon className="size-11" />
                  <span className="absolute -bottom-2 rounded-full bg-cta px-2.5 py-0.5 text-xs font-bold text-cta-fg tabular-nums">
                    {weeklyStreak}
                  </span>
                </>
              )}
            </div>
          </div>

          {TWINKLES.map((twinkle, index) => (
            <Sparkles
              key={index}
              className="cele-twinkle pointer-events-none absolute text-accent-ui"
              style={{
                left: twinkle.left,
                top: twinkle.top,
                width: twinkle.size,
                height: twinkle.size,
                animationDelay: twinkle.delay,
              }}
              aria-hidden
            />
          ))}
        </div>

        <div className="cele-rise mt-10 text-center" style={{ animationDelay: '0.15s' }}>
          <p className="m-0 text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
            {copy.eyebrow}
          </p>
          <h1
            id="workout-celebration-title"
            className="m-0 mt-2 text-[36px] font-bold leading-[1.1] tracking-[-0.02em]"
          >
            {copy.title}
          </h1>
        </div>

        <p
          id="workout-celebration-description"
          className="cele-rise mx-auto mt-4 max-w-[280px] text-center text-sm leading-[1.45] text-text2"
          style={{ animationDelay: '0.3s' }}
        >
          {copy.description}
        </p>

        {!isPlanned ? (
          <div
            className="cele-rise mt-5 flex justify-center"
            style={{ animationDelay: '0.4s' }}
          >
            <span className="rounded-xl bg-surface2 px-2.5 py-1 text-xs font-semibold text-text2 tabular-nums">
              Série : {weeklyStreak} semaine{weeklyStreak > 1 ? 's' : ''} d&apos;affilée
            </span>
          </div>
        ) : null}

        <div className="mt-auto pt-8">
          <Button type="button" variant="pill" onClick={onClose}>
            Continuer
          </Button>
        </div>
      </div>
    </div>
  )
}
