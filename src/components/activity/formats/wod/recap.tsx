import { Trophy } from 'lucide-react'

import type { RecapProps } from '@/components/activity/formats/contract'
import { compareWod, roundDurations, scoreHeadline, wodScore, wodSummary } from '@/components/activity/formats/wod/logic'
import { formatAmount, isStepped, planLabel } from '@/components/activity/formats/wod/plan'
import { WodImprint } from '@/components/activity/formats/wod/WodImprint'
import { RecapCard } from '@/components/activity/parts'
import { formatClock } from '@/lib/activity/format'
import { formatWorkoutDateTime } from '@/lib/stats/workout-metrics'
import { cn } from '@/lib/utils'

const MAX_BARS = 30

export function Headline({ activity }: RecapProps) {
  const score = wodScore(activity)
  const { value, label } = scoreHeadline(score)
  const name = score.plan.name || (activity.details.plan ? planLabel(score.plan) : '')
  return (
    <div className="space-y-3 text-center" data-testid="wod-headline">
      <div className="relative mx-auto size-[210px]">
        <WodImprint activity={activity} size={210} />
        <div className="absolute inset-0 grid place-content-center px-8">
          <p className={cn('font-bold leading-none tracking-[-0.04em]', value.length > 3 ? 'text-[40px]' : 'text-[60px]')}>{value}</p>
          <p className="mt-1 text-base font-bold leading-tight">{label}</p>
        </div>
      </div>
      {name || score.scaled || score.capped ? (
        <p className="text-sm text-text2">
          {[name, score.scaled ? 'adapté' : '', score.capped ? 'limite atteinte' : ''].filter(Boolean).join(', ')}
        </p>
      ) : null}
    </div>
  )
}

export function Recap({ activity, previous }: RecapProps) {
  const score = wodScore(activity)
  const { plan } = score
  const comparison = compareWod(activity, previous)
  const rounds = roundDurations(activity)
  const stepped = isStepped(plan)
  const slowest = Math.max(...rounds, 1)
  const fastest = stepped || rounds.length < 2 ? null : Math.min(...rounds)
  return (
    <>
      {comparison ? (
        <section className="rounded-[20px] bg-surface p-5" data-testid="wod-comparison">
          <h2 className="flex items-start gap-2 text-base font-bold">
            {comparison.best ? <Trophy className="mt-0.5 size-5 shrink-0 text-(--sport)" aria-hidden /> : null}
            {comparison.title}
          </h2>
          <p className="mt-1 text-sm text-text2">
            {comparison.best ? 'Ton meilleur score sur ce WOD. ' : ''}
            {comparison.last.workout?.started_at ? `${formatWorkoutDateTime(comparison.last.workout.started_at)}, ` : ''}
            {wodSummary(comparison.last)}
          </p>
        </section>
      ) : null}

      {rounds.length > 0 ? (
        <RecapCard title={stepped ? 'Tes étapes' : 'Ton rythme'}>
          <ol className="space-y-2">
            {rounds.slice(0, MAX_BARS).map((seconds, index) => (
              <li key={index} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-3 text-sm">
                <span className="[overflow-wrap:anywhere]">{stepped ? plan.moves[index]?.name : `Tour ${index + 1}`}</span>
                <span className="h-3.5" aria-hidden>
                  <span
                    className={cn('block h-full min-w-1 rounded-full bg-(--sport)', seconds === fastest ? '' : 'opacity-60')}
                    style={{ width: `${(seconds / slowest) * 100}%` }}
                  />
                </span>
                <span className="min-w-11 text-right font-bold">{formatClock(seconds)}</span>
              </li>
            ))}
          </ol>
          {rounds.length > MAX_BARS ? <p className="mt-3 text-sm text-text2">Et {rounds.length - MAX_BARS} de plus.</p> : null}
        </RecapCard>
      ) : null}

      {plan.moves.length > 0 && !stepped ? (
        <RecapCard title={plan.type === 'tabata' ? 'Les exercices' : 'Un tour'}>
          <ul className="space-y-1.5">
            {plan.moves.map((move, index) => (
              <li key={index} className="flex justify-between gap-4">
                <span className="[overflow-wrap:anywhere]">{move.name}</span>
                <span className="shrink-0 font-bold">
                  {[
                    move.reps.length > 1 ? `${move.reps.join('-')}${move.unit === 'reps' ? '' : ` ${move.unit}`}` : formatAmount(move.reps[0] ?? null, move.unit),
                    move.kg ? `${move.kg.toLocaleString('fr-FR')} kg` : '',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </RecapCard>
      ) : null}
    </>
  )
}
