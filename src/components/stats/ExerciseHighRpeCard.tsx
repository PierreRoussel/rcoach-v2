import { TrendingUp } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { useSetRpeEnabled } from '@/hooks/useProfile'
import {
  EXERCISE_METRIC_LABELS,
  formatMetricDelta,
  formatMetricValue,
  type ExerciseMetric,
} from '@/lib/stats/exercise-metric'
import { HIGH_RPE_THRESHOLD, type MetricComparison } from '@/lib/stats/exercise-progression'
import { describeActionError } from '@/lib/ui/query-error'

type ExerciseHighRpeCardProps = {
  metric: ExerciseMetric
  comparison: MetricComparison
  rpeEnabled: boolean
}

/** Même mesure que le graphique, limitée aux séries proches de l'échec. */
export function ExerciseHighRpeCard({ metric, comparison, rpeEnabled }: ExerciseHighRpeCardProps) {
  const setRpeEnabled = useSetRpeEnabled()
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">
            Notez l&apos;effort de vos séries en séance pour enrichir l&apos;analyse.
          </p>
          <Button
            type="button"
            variant="soft"
            size="sm"
            onClick={() =>
              setRpeEnabled.mutate(true, {
                onSuccess: () => toast.success('Suivi du RPE activé pour vos séances.'),
                onError: (error) =>
                  toast.error(describeActionError(error, "Impossible d'activer le RPE.")),
              })
            }
          >
            Activer le RPE
          </Button>
        </div>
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
