import { useMemo } from 'react'
import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import type { ProjectionChartPoint } from '@/lib/goals/weight-goal-setup-celebration'
import { formatWeightKg, type WeightGoal } from '@/lib/goals/weight-goal'
import { cn } from '@/lib/utils'

type WeightGoalProjectionMiniChartProps = {
  goal: Pick<WeightGoal, 'current_weight_kg' | 'target_weight_kg'>
  points: ProjectionChartPoint[]
  goalType: 'lose' | 'gain'
  className?: string
}

function buildYDomain(
  goal: Pick<WeightGoal, 'current_weight_kg' | 'target_weight_kg'>,
  points: ProjectionChartPoint[],
): [number, number] {
  const weights = [
    goal.current_weight_kg,
    goal.target_weight_kg,
    ...points.map((point) => point.weight),
  ]

  return [Math.min(...weights) - 0.5, Math.max(...weights) + 0.5]
}

export function WeightGoalProjectionMiniChart({
  goal,
  points,
  className,
}: WeightGoalProjectionMiniChartProps) {
  const yDomain = useMemo(() => buildYDomain(goal, points), [goal, points])

  if (points.length === 0) {
    return (
      <p className="text-center text-sm text-text2">
        Ajustez vos calories pour estimer une date.
      </p>
    )
  }

  return (
    <div className={cn(className)} style={{ width: '100%', height: 160 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--line)"
            vertical={false}
          />
          <XAxis
            dataKey="weekKey"
            tickLine={false}
            axisLine={{ stroke: 'var(--line)' }}
            tick={{ fontSize: 10, fill: 'var(--text2)' }}
            tickFormatter={(value: string) =>
              format(parseISO(value), 'd MMM', { locale: fr })
            }
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            domain={yDomain}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10, fill: 'var(--text2)' }}
            width={32}
          />
          <Tooltip
            labelFormatter={(value) =>
              format(parseISO(String(value)), 'd MMMM yyyy', { locale: fr })
            }
            contentStyle={{
              background: 'var(--surface2)',
              border: '1px solid var(--line-strong)',
              borderRadius: 12,
              fontSize: 12,
            }}
            formatter={(value) =>
              value != null ? [formatWeightKg(Number(value)), 'Poids'] : ['—', '']
            }
          />
          <ReferenceLine
            y={goal.target_weight_kg}
            stroke="var(--accent-ui)"
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
          <Line
            type="monotone"
            dataKey="weight"
            stroke="var(--brand-accent)"
            strokeWidth={2.5}
            dot={{ r: 3, fill: 'var(--brand-accent)' }}
            activeDot={{ r: 5 }}
            isAnimationActive
            animationDuration={1200}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
