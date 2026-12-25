import { useNavigate } from '@tanstack/react-router'

import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import type { TopExerciseByZone } from '@/lib/stats/analytics'
import { formatReps } from '@/lib/stats/exercise-metric'
import { formatStrengthKg } from '@/lib/strength/strength-level'
import { cn } from '@/lib/utils'
import { formatDurationClock } from '@/lib/workout/format-set-performance'

type MuscleZoneInsightsProps = {
  zones: TopExerciseByZone[]
}

/** Meilleure performance dans l'unité de l'exercice. */
function bestPerformance(zone: TopExerciseByZone): string | null {
  if (zone.oneRmKg != null) return `1RM est. ${formatStrengthKg(zone.oneRmKg)}\u00a0kg`
  if (zone.maxReps != null) return `Max ${formatReps(zone.maxReps)}`
  if (zone.maxDurationSeconds != null) return `Max ${formatDurationClock(zone.maxDurationSeconds)}`
  return null
}

function workTotal(zone: TopExerciseByZone): string | null {
  if (zone.volume > 0) return `${Math.round(zone.volume).toLocaleString('fr-FR')} kg·reps`
  return zone.totalReps > 0 ? formatReps(zone.totalReps) : null
}

function ZoneInsightCard({ zone }: { zone: TopExerciseByZone }) {
  const navigate = useNavigate()
  const performance = bestPerformance(zone)
  const isClickable = Boolean(zone.exerciseId)

  const content = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {zone.label}
          </p>
          <p className="font-display font-black text-foreground">
            <DisplayExerciseName
              name={zone.exerciseName}
              nameFr={zone.exerciseNameFr}
              exerciseId={zone.exerciseId}
            />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {[`${zone.sets} série${zone.sets > 1 ? 's' : ''}`, workTotal(zone)].filter(Boolean).join(' · ')}
          </p>
        </div>

        {performance ? (
          <p className="text-xs font-semibold text-foreground tabular-nums">{performance}</p>
        ) : null}
      </div>
    </>
  )

  if (!isClickable) {
    return (
      <div className="rounded-[20px] bg-surface p-4">{content}</div>
    )
  }

  return (
    <button
      type="button"
      className={cn(
        'w-full rounded-[20px] bg-surface p-4 text-left',
        'transition-colors hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
      )}
      onClick={() =>
        void navigate({
          to: '/app/stats/exercises/$exerciseId',
          params: { exerciseId: zone.exerciseId! },
          search: {
            from: 'featured',
            ...(zone.equipment ? { equipment: zone.equipment } : {}),
          },
        })
      }
    >
      {content}
    </button>
  )
}

export function MuscleZoneInsights({ zones }: MuscleZoneInsightsProps) {
  if (zones.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Aucun exercice enregistré par zone pour le moment.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {zones.map((zone) => (
        <ZoneInsightCard key={zone.muscle} zone={zone} />
      ))}
    </div>
  )
}
