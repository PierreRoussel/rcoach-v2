import { ArrowRight, Minus, TrendingDown, TrendingUp } from 'lucide-react'

import { Pill } from '@/design-system'
import {
  EXERCISE_METRIC_LABELS,
  formatMetricDelta,
  formatMetricValue,
  type ExerciseMetric,
} from '@/lib/stats/exercise-metric'
import type { MetricComparison } from '@/lib/stats/exercise-progression'
import { cn } from '@/lib/utils'

type ExerciseLoadComparisonCardProps = {
  metric: ExerciseMetric | null
  comparison: MetricComparison
}

/** Meilleure valeur de chaque moitié de la période, dans la mesure du graphique. */
export function ExerciseLoadComparisonCard({
  metric,
  comparison: { baseline, current, delta, deltaPercent },
}: ExerciseLoadComparisonCardProps) {
  if (!metric || !baseline || !current || delta == null) {
    const latest = current ?? baseline
    return (
      <div className="rounded-[20px] bg-surface px-5 py-6 text-center">
        <p className="text-sm text-muted-foreground">
          Pas encore assez de données pour comparer le début et la fin de cette période.
        </p>
        {latest ? (
          <p className="mt-2 font-data text-sm text-foreground">Dernier pic : {latest.label}</p>
        ) : null}
      </div>
    )
  }

  const improved = delta > 0
  const declined = delta < 0
  const stable = delta === 0
  const caption = EXERCISE_METRIC_LABELS[metric]

  return (
    <div className="rounded-[20px] bg-surface p-5" data-testid="exercise-comparison-card">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <div className="space-y-1 text-center">
          <p className="font-data text-xs font-semibold uppercase tracking-[0.12em] text-text2">
            Première moitié
          </p>
          <p className="font-display text-3xl font-black leading-none text-foreground/80">
            {formatMetricValue(metric, baseline.value)}
          </p>
          <p className="text-xs text-muted-foreground">{caption}</p>
        </div>

        <div className="flex flex-col items-center gap-2">
          <div
            className={cn(
              'flex size-10 items-center justify-center rounded-full bg-surface2',
              improved && 'text-sage',
              declined && 'text-destructive',
              stable && 'text-text2',
            )}
          >
            {improved ? (
              <TrendingUp className="size-4" />
            ) : declined ? (
              <TrendingDown className="size-4" />
            ) : (
              <Minus className="size-4" />
            )}
          </div>
          <ArrowRight className="size-4 text-muted-foreground" />
          <Pill
            tone={improved ? 'primary' : declined ? 'purple' : 'default'}
            className="font-data text-[10px]"
          >
            {formatMetricDelta(metric, delta)}
            {deltaPercent != null
              ? ` · ${deltaPercent > 0 ? '+' : ''}${deltaPercent.toLocaleString('fr-FR')} %`
              : ''}
          </Pill>
        </div>

        <div className="space-y-1 text-center">
          <p className="font-data text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
            Seconde moitié
          </p>
          <p className="font-display text-3xl font-black leading-none text-foreground">
            {formatMetricValue(metric, current.value)}
          </p>
          <p className="text-xs font-medium text-text2">{caption}</p>
        </div>
      </div>
    </div>
  )
}
