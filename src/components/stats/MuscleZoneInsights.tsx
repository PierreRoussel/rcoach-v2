import { useNavigate } from '@tanstack/react-router'
import { Trophy } from 'lucide-react'

import { Pill } from '@/design-system'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import type { TopExerciseByZone } from '@/lib/stats/analytics'
import { cn } from '@/lib/utils'

type MuscleZoneInsightsProps = {
  zones: TopExerciseByZone[]
}

function percentileTone(percentile: number): 'primary' | 'secondary' | 'accent' | 'purple' | 'default' {
  if (percentile >= 90) {
    return 'purple'
  }
  if (percentile >= 75) {
    return 'primary'
  }
  if (percentile >= 50) {
    return 'secondary'
  }
  return 'default'
}

function ZoneInsightCard({ zone }: { zone: TopExerciseByZone }) {
  const navigate = useNavigate()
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
            {zone.sets} sets · {Math.round(zone.volume).toLocaleString('fr-FR')} kg·reps
          </p>
        </div>

        {zone.strength ? (
          <div className="text-right">
            <Pill tone={percentileTone(zone.strength.percentile)}>
              <Trophy className="size-3" />
              {zone.strength.percentile}e percentile
            </Pill>
            <p className="mt-2 text-xs font-semibold text-brand-accent">
              {zone.strength.tierLabel}
            </p>
            <p className="text-xs text-muted-foreground">
              1RM est. {zone.strength.oneRmKg} kg
              {zone.strength.isEstimated ? ' · repère zone' : ''}
            </p>
          </div>
        ) : (
          <Pill tone="default">Force N/A</Pill>
        )}
      </div>

      {zone.strength ? (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface2">
          <div
            className="h-full rounded-full bg-accent-ui transition-all"
            style={{ width: `${zone.strength.percentile}%` }}
          />
        </div>
      ) : null}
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
