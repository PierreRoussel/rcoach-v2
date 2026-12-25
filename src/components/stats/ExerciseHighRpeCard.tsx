import { TrendingUp } from 'lucide-react'

import { Pill } from '@/design-system'
import {
  EXERCISE_METRIC_LABELS,
  formatMetricDelta,
  formatMetricValue,
  type ExerciseMetric,
} from '@/lib/stats/exercise-metric'
import { HIGH_RPE_THRESHOLD, type MetricComparison } from '@/lib/stats/exercise-progression'

type ExerciseHighRpeCardProps = {
  metric: ExerciseMetric
  comparison: MetricComparison
  rpeEnabled: boolean
}

/** Même mesure que le graphique, limitée aux séries proches de l'échec. */
export function ExerciseHighRpeCard({ metric, comparison, rpeEnabled }: ExerciseHighRpeCardProps) {
  const { baseline, current, delta } = comparison
  const latest = current ?? baseline
  // « Reps totales » n'a pas de sens série par série : on suit la meilleure série.
  const setMetric = metric === 'totalReps' ? 'maxReps' : metric

  return (
    <div className="space-y-3 rounded-[20px] bg-surface p-5" data-testid="exercise-high-rpe-card">
      <div className="flex items-center gap-2">
        <TrendingUp className="size-4 text-brand-accent" />
        <p className="font-display text-sm font-black">
          Performance RPE élevé (≥ {HIGH_RPE_THRESHOLD})
        </p>
      </div>

      {!rpeEnabled ? (
        <p className="text-xs text-muted-foreground">
          Activez le RPE dans votre profil pour enrichir l&apos;analyse.
        </p>
      ) : null}

      {latest ? (
        <p className="font-data text-sm text-foreground">{latest.label}</p>
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Pas encore de série à RPE ≥ {HIGH_RPE_THRESHOLD} sur cette période. Notez votre effort pour
          suivre la progression.
        </p>
      )}

      {latest ? (
        <>
          <p className="text-sm text-muted-foreground">{EXERCISE_METRIC_LABELS[setMetric]}</p>
          <div className="flex flex-wrap gap-2">
            {baseline ? (
              <Pill tone="secondary">
                Première moitié : {formatMetricValue(setMetric, baseline.value)}
              </Pill>
            ) : null}
            {current ? (
              <Pill tone="primary">
                Seconde moitié : {formatMetricValue(setMetric, current.value)}
              </Pill>
            ) : null}
            {delta != null ? (
              <Pill tone={delta >= 0 ? 'solid-accent' : 'purple'}>
                {formatMetricDelta(setMetric, delta)}
              </Pill>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  )
}
