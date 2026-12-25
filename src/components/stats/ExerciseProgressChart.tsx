import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { ChartFigure } from '@/design-system'
import type { SessionRepEstimate } from '@/hooks/useExerciseProgression'
import {
  EXERCISE_METRIC_LABELS,
  formatMetricValue,
  formatReps,
  type ExerciseMetric,
} from '@/lib/stats/exercise-metric'
import type { ExerciseTimelinePoint } from '@/lib/stats/exercise-progression'
import { summarizeTrend } from '@/lib/ui/chart-summary'
import { formatDurationClock } from '@/lib/workout/format-set-performance'

type ExerciseProgressChartProps = {
  metric: ExerciseMetric | null
  timeline: ExerciseTimelinePoint[]
  /** Max de reps estimé par séance, distinct des reps réellement faites. */
  estimates?: SessionRepEstimate[]
}

type ChartRow = {
  time: number
  value?: number
  label?: string
  isRough?: boolean
  estimate?: number
}

const DAY_MS = 86_400_000
const MAX_TICKS = 5
const UNITS: Record<ExerciseMetric, string> = {
  oneRm: 'kg',
  addedLoad: 'kg',
  maxReps: 'reps',
  totalReps: 'reps',
  duration: 's',
  distance: 'km',
}

function buildRows(timeline: ExerciseTimelinePoint[], estimates: SessionRepEstimate[]): ChartRow[] {
  const rows = new Map<string, ChartRow>()
  for (const { date, value, label, isRough } of timeline) {
    rows.set(date, { time: Date.parse(date), value, label, isRough })
  }
  for (const { date, reps } of estimates) {
    rows.set(date, { time: Date.parse(date), ...rows.get(date), estimate: reps })
  }
  return [...rows.values()].sort((left, right) => left.time - right.time)
}

/** Graduations régulières dans le temps, au plus une par jour. */
function timeTicks(first: number, last: number): number[] {
  const count = Math.min(MAX_TICKS, Math.floor((last - first) / DAY_MS) + 1)
  if (count < 2) return [first]
  return Array.from({ length: count }, (_, index) => first + ((last - first) * index) / (count - 1))
}

type DotProps = { cx?: number; cy?: number; payload?: ChartRow }

function ValueDot({ cx, cy, payload }: DotProps) {
  if (cx == null || cy == null || payload?.value == null) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill={payload.isRough ? 'var(--surface)' : 'var(--chart-1)'}
      stroke="var(--chart-1)"
      strokeWidth={2}
    />
  )
}

function EstimateDot({ cx, cy, payload }: DotProps) {
  if (cx == null || cy == null || payload?.estimate == null) return null
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4}
      fill="var(--surface)"
      stroke="var(--chart-1)"
      strokeWidth={2}
      data-testid="chart-estimate-dot"
    />
  )
}

function ChartTooltip({
  metric,
  active,
  payload,
}: {
  metric: ExerciseMetric
  active?: boolean
  payload?: ReadonlyArray<{ payload?: ChartRow }>
}) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  return (
    <div className="rounded-xl border border-line-strong bg-surface2 px-3 py-2 text-xs text-foreground">
      <p className="text-text2">{format(row.time, 'd MMM yyyy', { locale: fr })}</p>
      {row.value != null ? (
        <p className="font-semibold">
          {formatMetricValue(metric, row.value)}
          {row.label ? ` (${row.label})` : ''}
        </p>
      ) : null}
      {row.isRough ? <p>Estimation large : plus de 12 reps</p> : null}
      {row.estimate != null ? <p>Max estimé : ≈ {formatReps(row.estimate)}</p> : null}
    </div>
  )
}

function LegendItem({ label, hollow = false }: { label: string; hollow?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="inline-block size-2.5 rounded-full border-2 border-[var(--chart-1)]"
        style={{ background: hollow ? 'transparent' : 'var(--chart-1)' }}
      />
      {label}
    </span>
  )
}

export function ExerciseProgressChart({
  metric,
  timeline,
  estimates = [],
}: ExerciseProgressChartProps) {
  const shownEstimates = metric === 'maxReps' ? estimates : []
  const rows = buildRows(timeline, shownEstimates)

  if (!metric || rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Pas assez de données pour afficher la progression sur cette période.
      </p>
    )
  }

  const first = rows[0]!.time
  const last = rows.at(-1)!.time
  const padding = Math.max((last - first) * 0.04, DAY_MS / 2)
  const spansYears = new Date(first).getFullYear() !== new Date(last).getFullYear()
  const dateLabel = (time: number, withYear = spansYears) =>
    format(time, withYear ? 'MMM yy' : 'd MMM', { locale: fr })
  const title = EXERCISE_METRIC_LABELS[metric]
  const hasRough = rows.some((row) => row.isRough)
  const hasEstimates = shownEstimates.length > 0

  const summary = [
    summarizeTrend({
      title: hasEstimates ? `${title}, fait` : title,
      unit: UNITS[metric],
      points: timeline.map((point) => ({
        label: dateLabel(Date.parse(point.date), false),
        value: point.value,
      })),
    }),
    hasEstimates
      ? summarizeTrend({
          title: `${title}, estimé`,
          unit: UNITS[metric],
          points: shownEstimates.map((point) => ({
            label: dateLabel(Date.parse(point.date), false),
            value: point.reps,
          })),
        })
      : '',
  ].join(' ')

  return (
    <ChartFigure
      summary={summary}
      table={{
        headers: ['Date', title, ...(hasEstimates ? ['Max estimé'] : [])],
        rows: rows.map((row) => [
          format(row.time, 'd MMM yyyy', { locale: fr }),
          row.value != null ? formatMetricValue(metric, row.value) : '—',
          ...(hasEstimates ? [row.estimate != null ? `≈ ${formatReps(row.estimate)}` : '—'] : []),
        ]),
      }}
    >
      {hasEstimates || hasRough ? (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text2">
          <LegendItem label={hasEstimates ? 'Fait' : 'Estimation fiable'} />
          <LegendItem label={hasEstimates ? 'Estimé' : 'Estimation large'} hollow />
        </div>
      ) : null}
      <div className="h-64 w-full" data-testid="exercise-progress-chart" data-metric={metric}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="time"
              type="number"
              scale="time"
              domain={[first - padding, last + padding]}
              ticks={timeTicks(first, last)}
              tickFormatter={(time: number) => dateLabel(time)}
              tick={{ fontSize: 11, fill: 'var(--text2)' }}
            />
            <YAxis
              width={44}
              allowDecimals={metric === 'distance'}
              tickFormatter={metric === 'duration' ? formatDurationClock : undefined}
              tick={{ fontSize: 11, fill: 'var(--text2)' }}
            />
            <Tooltip content={<ChartTooltip metric={metric} />} />
            <Line
              type="linear"
              dataKey="value"
              connectNulls
              stroke="var(--chart-1)"
              strokeWidth={2}
              dot={<ValueDot />}
              activeDot={{ r: 6 }}
            />
            {hasEstimates ? (
              <Line dataKey="estimate" stroke="none" dot={<EstimateDot />} activeDot={false} />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {rows.length === 1 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Encore une séance pour voir ta progression.
        </p>
      ) : null}
    </ChartFigure>
  )
}
