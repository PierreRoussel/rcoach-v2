import { Check, Pause, Play } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { ExerciseBodyMap } from '@/components/workout/ExerciseBodyMap'
import { useExerciseVisual } from '@/hooks/useExerciseVisual'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/utils'

import './simple-view.css'

const focusRing = 'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus'
const press = 'transition-transform active:scale-[0.97] motion-reduce:active:scale-100'

type FigureExercise = {
  exerciseId?: string | null
  exerciseName: string
  equipment?: string | null
  muscleGroup?: string | null
  secondaryMuscleGroups?: string[] | null
}

/** Progression de la séance et menu, posés en haut de la scène. */
export function SimpleHeader({ label, ratios, menu }: { label: string; ratios: number[]; menu: ReactNode }) {
  return (
    <div className="relative z-10 px-5">
      <div className="flex gap-1.5" aria-hidden>
        {ratios.map((ratio, index) => (
          <span key={index} className="simple-track h-1 flex-1 overflow-hidden rounded-full">
            <span className="block h-full rounded-full bg-current" style={{ width: `${ratio * 100}%` }} />
          </span>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">{label}</p>
        {menu}
      </div>
    </div>
  )
}

/** Grande figure : les positions s'enchaînent comme une démonstration, avec pause. */
export function FigureStage({ exercise, name, children }: { exercise?: FigureExercise; name: string; children: ReactNode }) {
  const reduced = usePrefersReducedMotion()
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
  const visual = useExerciseVisual(exercise)
  // Photo hors ligne ou supprimée : on retombe sur le dessin.
  const photoUrl = visual.photoUrl !== brokenUrl ? visual.photoUrl : null
  const illustration = photoUrl ? null : visual.illustration
  const count = illustration?.steps.length ?? 0
  const playing = !reduced && !paused && count > 1

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % count), 1500)
    return () => window.clearInterval(timer)
  }, [playing, count])

  return (
    <div className="simple-stage flex min-h-[180px] flex-1 flex-col rounded-b-[32px]">
      {children}
      <div className="relative min-h-0 flex-1">
        {photoUrl ? (
          <img src={photoUrl} alt={`Illustration ${name}`} className="absolute inset-x-5 inset-y-0 h-full w-[calc(100%-2.5rem)] rounded-3xl object-cover" onError={() => setBrokenUrl(photoUrl)} />
        ) : illustration ? (
          <div className="exercise-step-illustration simple-figure absolute inset-x-5 inset-y-0" role="img" aria-label={`Illustration ${name}`}>
            {illustration.steps.map((step, position) => (
              <div
                key={step.label}
                className={cn('absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none', position === index % count ? 'opacity-100' : 'opacity-0')}
                // SVG versionné ou généré par le modèle articulé, jamais d'entrée utilisateur.
                dangerouslySetInnerHTML={{ __html: step.svg }}
              />
            ))}
          </div>
        ) : exercise ? (
          <div className="simple-body-map absolute inset-x-5 inset-y-0 flex items-center justify-center">
            <ExerciseBodyMap muscleGroup={exercise.muscleGroup} secondaryMuscleGroups={exercise.secondaryMuscleGroups} />
          </div>
        ) : null}
      </div>
      {count > 1 ? (
        <div className="flex items-center justify-between px-5 pb-1.5">
          <div className="flex gap-4">
            {illustration!.steps.map((step, position) => (
              <button
                key={step.label}
                type="button"
                aria-pressed={position === index % count}
                className={cn('min-h-11 text-[13px] font-semibold', focusRing, position === index % count ? 'text-foreground' : 'text-text2')}
                onClick={() => {
                  setIndex(position)
                  setPaused(true)
                }}
              >
                <span className={cn('border-b-2 pb-0.5', position === index % count ? 'border-current' : 'border-transparent')}>{step.label}</span>
              </button>
            ))}
          </div>
          {reduced ? null : (
            <button
              type="button"
              aria-label={paused ? 'Lancer la démonstration' : 'Mettre la démonstration en pause'}
              className={cn('-mr-3 flex size-11 items-center justify-center rounded-full', focusRing)}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
            </button>
          )}
        </div>
      ) : (
        <div className="h-4" />
      )}
    </div>
  )
}

/** Vignette de l'exercice dans la liste. */
export function FigureThumb({ exercise, fallback }: { exercise: FigureExercise; fallback: number }) {
  const { photoUrl, illustration } = useExerciseVisual(exercise)
  const [broken, setBroken] = useState(false)
  if (photoUrl && !broken) return <img src={photoUrl} alt="" className="size-14 rounded-2xl object-cover" onError={() => setBroken(true)} />
  const svg = illustration?.steps[0]?.svg
  if (!svg) return <span className="text-lg font-bold tabular-nums">{fallback}</span>
  return <span aria-hidden className="exercise-step-illustration simple-figure block size-12" dangerouslySetInnerHTML={{ __html: svg }} />
}

export function BigNumbers({ items, compact }: { items: { value: string; unit: string }[]; compact?: boolean }) {
  return (
    <div className={cn('flex', compact ? 'gap-5' : 'gap-8')}>
      {items.map(({ value, unit }) => (
        <p key={unit} className={cn('font-bold tabular-nums', compact ? 'flex items-baseline gap-1.5' : 'simple-number')}>
          <span className={cn('block leading-[0.9] tracking-[-0.045em]', compact && 'text-[34px]')}>{value}</span>
          <span className={cn('block font-semibold tracking-normal text-text2', compact ? 'text-base' : 'mt-1.5 text-base leading-tight')}>{!compact && unit === 's' ? 'secondes' : unit}</span>
        </p>
      ))}
    </div>
  )
}

const EFFORTS = [
  { rpe: 6, label: 'Facile', reserve: 'encore 4 répétitions possibles', look: 'h-[56%] bg-sage text-bg' },
  { rpe: 7, label: 'Bien', reserve: 'encore 3 répétitions possibles', look: 'h-[67%] bg-sage text-bg' },
  { rpe: 8, label: 'Dur', reserve: 'encore 2 répétitions possibles', look: 'h-[78%] bg-cta text-cta-fg' },
  { rpe: 9, label: 'Très dur', reserve: 'encore 1 répétition possible', look: 'h-[89%] bg-flame text-bg' },
  { rpe: 10, label: 'À fond', reserve: 'plus aucune répétition possible', look: 'h-full bg-fat text-bg' },
] as const

/** Échelle d'effort : hauteur et couleur montent avec la difficulté. Le chiffre (RPE) est enregistré, pas affiché. */
export function EffortScale({ onPick }: { onPick: (rpe: number) => void }) {
  return (
    <div className="simple-effort flex items-end gap-2">
      {EFFORTS.map(({ rpe, label, reserve, look }) => (
        <button
          key={rpe}
          type="button"
          aria-label={`${label} : ${reserve}`}
          className={cn('flex min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-2xl pb-2.5', look, press, focusRing)}
          onClick={() => onPick(rpe)}
        >
          <span className="whitespace-nowrap text-sm font-bold leading-none">{label}</span>
        </button>
      ))}
    </div>
  )
}

/** Séries de l'exercice : une pastille par série, touchable une fois faite pour la dévalider. */
export function SetPills({ sets, current, onUndo }: { sets: { setIndex: number; completedAt?: string | null }[]; current: number; onUndo: (setIndex: number) => void }) {
  return (
    <div className="flex gap-1.5">
      {sets.map((entry) => {
        const done = Boolean(entry.completedAt)
        const look = cn(
          'flex h-7 w-full items-center justify-center rounded-full text-[13px] font-bold tabular-nums',
          done ? 'bg-sage text-bg' : entry.setIndex === current ? 'bg-foreground text-bg' : 'bg-surface2 text-text2',
        )
        return done ? (
          <button key={entry.setIndex} type="button" aria-label={`Dévalider la série ${entry.setIndex + 1}`} className={cn('flex h-11 flex-1 items-center rounded-full', focusRing)} onClick={() => onUndo(entry.setIndex)}>
            <span className={look}><Check className="size-4" strokeWidth={3} aria-hidden /></span>
          </button>
        ) : (
          <span key={entry.setIndex} aria-hidden className="flex h-11 flex-1 items-center"><span className={look}>{entry.setIndex + 1}</span></span>
        )
      })}
    </div>
  )
}
