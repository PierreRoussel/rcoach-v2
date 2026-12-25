import { Button } from '@/components/ui/button'
import { EXERCISE_METRIC_LABELS, type ExerciseMetric } from '@/lib/stats/exercise-metric'
import { cn } from '@/lib/utils'

type ExerciseMetricTabsProps = {
  metrics: readonly ExerciseMetric[]
  value: ExerciseMetric | null
  onChange: (metric: ExerciseMetric) => void
}

/** Choix de la mesure affichée ; rien à choisir avec une seule. */
export function ExerciseMetricTabs({ metrics, value, onChange }: ExerciseMetricTabsProps) {
  if (metrics.length < 2) return null

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Mesure affichée">
      {metrics.map((metric) => (
        <Button
          key={metric}
          type="button"
          size="sm"
          variant="tonal"
          aria-pressed={metric === value}
          className={cn(
            'min-h-11 px-3',
            metric === value && 'outline outline-2 outline-accent-ui text-brand-accent',
          )}
          onClick={() => onChange(metric)}
        >
          {EXERCISE_METRIC_LABELS[metric]}
        </Button>
      ))}
    </div>
  )
}
