import { useActiveWorkoutElapsed } from '@/hooks/useActiveWorkoutElapsed'
import {
  computeWorkoutProgressPercent,
  countCompletedSets,
  countPlannedSets,
  type CircuitExercise,
} from '@/lib/workout/workout-circuit'
import { cn } from '@/lib/utils'

const RING_SIZE = 64
const STROKE_WIDTH = 6
const RING_RADIUS = 27

type ActiveWorkoutSummaryTileProps = {
  startedAt: string
  exercises: CircuitExercise[]
  currentExerciseLabel?: string | null
  className?: string
  sessionMode?: 'circuit' | 'emom'
  emomMinuteLabel?: string | null
  emomProgressPercent?: number | null
  levelLabel?: string | null
  onChangeLevel?: () => void
}

function WorkoutProgressRing({ percent }: { percent: number }) {
  const center = RING_SIZE / 2
  const circumference = 2 * Math.PI * RING_RADIUS
  const dashOffset = circumference * (1 - Math.min(percent, 100) / 100)

  return (
    <div className="relative size-16 shrink-0" aria-hidden>
      <svg
        className="-rotate-90"
        width={RING_SIZE}
        height={RING_SIZE}
        viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
      >
        <circle
          cx={center}
          cy={center}
          r={RING_RADIUS}
          fill="none"
          strokeWidth={STROKE_WIDTH}
          className="stroke-surface2"
        />
        <circle
          cx={center}
          cy={center}
          r={RING_RADIUS}
          fill="none"
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="stroke-accent-ui transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums text-foreground">
        {percent}%
      </div>
    </div>
  )
}

export function ActiveWorkoutSummaryTile({
  startedAt,
  exercises,
  currentExerciseLabel,
  className,
  sessionMode = 'circuit',
  emomMinuteLabel,
  emomProgressPercent,
  levelLabel,
  onChangeLevel,
}: ActiveWorkoutSummaryTileProps) {
  const elapsed = useActiveWorkoutElapsed(startedAt)
  const isEmom = sessionMode === 'emom'

  const completedSets = countCompletedSets(exercises)
  const totalSets = countPlannedSets(exercises)
  const progressPercent = isEmom
    ? Math.round(emomProgressPercent ?? 0)
    : Math.round(computeWorkoutProgressPercent(exercises))

  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-[20px] bg-surface px-5 py-4',
        className,
      )}
      aria-label="Récapitulatif de la séance en cours"
    >
      <div className="flex items-center gap-4">
        <WorkoutProgressRing percent={progressPercent} />

        <div
          className="min-w-0 flex-1"
          aria-label={`Durée écoulée : ${elapsed ?? '0:00'}`}
        >
          <p className="text-[40px] font-bold leading-none tracking-[-0.02em] tabular-nums text-foreground">
            {elapsed ?? '0:00'}
          </p>
          <p className="mt-1 text-[13px] text-text2">Durée</p>
        </div>

        {isEmom ? null : (
          <div className="text-right">
            <p className="text-[28px] font-bold leading-none tabular-nums text-foreground">
              {completedSets}
              <span className="text-base text-text2">/{totalSets}</span>
            </p>
            <p className="mt-1 text-[13px] text-text2">séries</p>
          </div>
        )}
      </div>

      <p className="min-w-0 truncate border-t border-line pt-3 text-[13px] text-text2">
        En cours :{' '}
        <span className="font-semibold text-foreground">
          {isEmom
            ? (emomMinuteLabel ?? currentExerciseLabel ?? 'EMOM')
            : (currentExerciseLabel ?? 'Aucun exercice')}
        </span>
      </p>
      {levelLabel ? (
        <div className="-mb-2 flex min-h-11 items-center justify-between border-t border-line pt-1 text-sm">
          <span className="font-semibold">{levelLabel}</span>
          {onChangeLevel ? (
            <button type="button" className="-mr-2 min-h-11 px-2 font-semibold text-brand-accent" onClick={onChangeLevel}>Changer</button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
