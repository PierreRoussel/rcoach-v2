import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'

import { ChartFigure } from '@/design-system'
import type { RadarMusclePoint } from '@/lib/stats/analytics'
import { summarizeDistribution } from '@/lib/ui/chart-summary'

type MuscleRadarChartProps = {
  data: RadarMusclePoint[]
}

export function MuscleRadarChart({ data }: MuscleRadarChartProps) {
  if (data.every((point) => point.value === 0)) {
    return (
      <p className="text-sm text-muted-foreground">
        Pas assez de données pour le graphique radar.
      </p>
    )
  }

  return (
    <ChartFigure summary={summarizeDistribution({
        title: 'Fréquence relative des zones travaillées',
        unit: '%',
        items: data.map((point) => ({ label: point.label, value: point.value })),
      })}>
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={data} cx="50%" cy="50%" outerRadius="72%">
            <PolarGrid stroke="var(--line)" />
            <PolarAngleAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: 'var(--text2)' }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tick={{ fontSize: 10, fill: 'var(--text2)' }}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--surface2)',
                border: '1px solid var(--line-strong)',
                borderRadius: 12,
                fontSize: 12,
              }}
              formatter={(value) => [`${value ?? 0}%`, 'Fréquence relative']}
            />
            <Radar
              name="Zones"
              dataKey="value"
              stroke="var(--chart-2)"
              fill="var(--chart-2)"
              fillOpacity={0.35}
              strokeWidth={2}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </ChartFigure>
  )
}
