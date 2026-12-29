import { Radio, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'

import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import type { LiveMoment } from '@/lib/group-class/live/steps'
import { clockLabel } from '@/lib/group-class/live/steps'
import { cn } from '@/lib/utils'

/** Fond des textes posés sur la vidéo : lisibles quelle que soit l'image. */
export const OVERLAY = 'rounded-[12px] bg-background/85 text-foreground'

/** Image d'une piste vidéo, sans son : le son passe par `LiveAudio`. */
export function LiveVideo({
  track,
  mirrored = false,
  label,
  className,
}: {
  track: MediaStreamTrack
  mirrored?: boolean
  label: string
  className?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.srcObject = new MediaStream([track])
    void video.play().catch(() => undefined)
    return () => {
      video.srcObject = null
    }
  }, [track])
  return (
    <video
      ref={ref}
      muted
      autoPlay
      playsInline
      aria-label={label}
      className={cn('size-full object-cover', mirrored && '-scale-x-100', className)}
    />
  )
}

/** Son d'une piste. Le navigateur peut le bloquer sans geste : `onBlocked` propose alors un bouton. */
export function LiveAudio({ track, onBlocked }: { track: MediaStreamTrack; onBlocked: () => void }) {
  const ref = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const audio = ref.current
    if (!audio) return
    audio.srcObject = new MediaStream([track])
    audio.play().catch((error: unknown) => {
      if (error instanceof Error && error.name === 'NotAllowedError') onBlocked()
    })
    return () => {
      audio.srcObject = null
    }
  }, [track, onBlocked])
  // Voix en direct : aucun sous-titre n'existe.
  // eslint-disable-next-line jsx-a11y/media-has-caption
  return <audio ref={ref} autoPlay data-live-audio />
}

export function playBlockedAudio() {
  for (const audio of document.querySelectorAll<HTMLAudioElement>('audio[data-live-audio]')) {
    void audio.play().catch(() => undefined)
  }
}

export function LiveBadge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-destructive px-3 py-1.5 text-[13px] font-bold text-destructive-foreground tabular-nums',
        className,
      )}
    >
      <Radio className="size-3.5" aria-hidden />
      {children}
    </span>
  )
}

/** Commande ronde avec son nom dessous, 44 px au moins. */
export function LiveControl({
  icon: Icon,
  label,
  tone = 'default',
  className,
  ...props
}: { icon: LucideIcon; label: string; tone?: 'default' | 'on' | 'end' } & Omit<ComponentProps<'button'>, 'children'>) {
  return (
    <button
      type="button"
      className={cn(
        'flex min-w-16 flex-col items-center gap-1.5 rounded-2xl text-xs font-semibold outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'flex h-11 w-14 items-center justify-center rounded-full bg-surface2',
          tone === 'on' && 'bg-sage text-background',
          tone === 'end' && 'bg-destructive text-destructive-foreground',
        )}
      >
        <Icon className="size-[22px]" strokeWidth={1.75} aria-hidden />
      </span>
      {label}
    </button>
  )
}

function StepName({ name, exerciseId }: { name: string; exerciseId: string | null }) {
  return exerciseId ? <DisplayExerciseName name={name} exerciseId={exerciseId} /> : name
}

/** « Ensuite : repos, 20 s ». */
export function NextLine({ moment }: { moment: LiveMoment }) {
  if (!moment.next) return null
  return (
    <>
      Ensuite : <StepName name={moment.next.name} exerciseId={moment.next.exerciseId} />
      {moment.next.detail ? `, ${moment.next.detail}` : ''}
    </>
  )
}

/** Exercice en cours et chrono. `large` : lisible à 2 m sur l'écran du participant. */
export function MomentPanel({
  moment,
  large = false,
  className,
}: {
  moment: LiveMoment
  large?: boolean
  className?: string
}) {
  const label = moment.paused ? 'En pause' : [moment.round, moment.detail].filter(Boolean).join(', ')
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <div className="min-w-0">
        {label ? (
          <p className={cn('font-semibold text-brand-accent', large ? 'text-base' : 'text-[13px]')}>{label}</p>
        ) : null}
        <p className={cn('leading-tight font-bold break-words', large ? 'text-2xl md:text-3xl' : 'text-lg')}>
          <StepName name={moment.name} exerciseId={moment.exerciseId} />
        </p>
        <p className={cn('text-text2', large ? 'text-base' : 'text-[13px]')}>
          <NextLine moment={moment} />
        </p>
      </div>
      {moment.state === 'done' ? null : (
        <p
          role="timer"
          aria-label={moment.countdown ? 'Temps restant' : 'Temps écoulé'}
          className={cn(
            'shrink-0 leading-none font-bold tabular-nums',
            large ? 'text-[52px] md:text-[64px]' : 'text-[40px]',
          )}
        >
          {clockLabel(moment.seconds)}
        </p>
      )}
    </div>
  )
}

export function MomentProgress({ moment }: { moment: LiveMoment }) {
  if (moment.progress === null) return null
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-surface2" aria-hidden>
      <div className="h-full bg-accent-ui" style={{ width: `${moment.progress * 100}%` }} />
    </div>
  )
}
