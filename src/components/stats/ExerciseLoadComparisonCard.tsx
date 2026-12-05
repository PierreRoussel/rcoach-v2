import { ArrowRight, Minus, TrendingDown, TrendingUp } from 'lucide-react'

import { Pill } from '@/design-system'
import type { LoadProgressComparison } from '@/lib/stats/exercise-progression'
import { cn } from '@/lib/utils'

type ExerciseLoadComparisonCardProps = {
  comparison: LoadProgressComparison
}

function metricCaption(metric: LoadProgressComparison['metric']) {
  if (metric === 'reps') {
    return 'Meilleures reps'
  }

  return 'Meilleure charge'
}

export function ExerciseLoadComparisonCard({
  comparison,
}: ExerciseLoadComparisonCardProps) {
  if (!comparison.hasEnoughData) {
    return (
      <div className="rounded-[20px] bg-surface px-5 py-6 text-center">
        <p className="text-sm text-muted-foreground">
          Pas encore assez de données pour comparer le debut et la fin de cette période.
        </p>
        {comparison.currentLabel ? (
          <p className="mt-2 font-data text-sm text-foreground">
            Dernier pic : {comparison.currentLabel}
          </p>
        ) : null}
      </div>
    )
  }

  const improved = comparison.delta != null && comparison.delta > 0
  const declined = comparison.delta != null && comparison.delta < 0
  const stable = comparison.delta === 0
  const caption = metricCaption(comparison.metric)
  const unit = comparison.metric === 'reps' ? 'reps' : 'kg'

  return (
    <div className="rounded-[20px] bg-surface p-5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <div className="space-y-1 text-center">
          <p className="font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-text2">
            {comparison.baselinePeriodLabel}
          </p>
          <p className="font-display text-3xl font-black leading-none text-foreground/80">
            {comparison.baselineLabel}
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
          {comparison.delta != null ? (
            <Pill
              tone={improved ? 'primary' : declined ? 'purple' : 'default'}
              className="font-data text-[10px]"
            >
              {comparison.delta > 0 ? '+' : ''}
              {comparison.delta} {unit}
              {comparison.deltaPercent != null ? ` · ${comparison.deltaPercent > 0 ? '+' : ''}${comparison.deltaPercent}%` : ''}
            </Pill>
          ) : null}
        </div>

        <div className="space-y-1 text-center">
          <p className="font-data text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-accent">
            {comparison.currentPeriodLabel}
          </p>
          <p className="font-display text-3xl font-black leading-none text-foreground">
            {comparison.currentLabel}
          </p>
          <p className="text-xs font-medium text-text2">{caption}</p>
        </div>
      </div>
    </div>
  )
}
