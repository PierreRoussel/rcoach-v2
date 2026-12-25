import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartFigure } from '@/design-system'
import type { TrainingTotals, WeeklyStatsPoint } from '@/lib/stats/weekly-stats'
import { summarizeTrend } from '@/lib/ui/chart-summary'
import { cn } from '@/lib/utils'

const MEASURES = [
  { id: 'sets', label: 'Séries', unit: 'séries' },
  { id: 'volume', label: 'Volume', unit: 'kg' },
] as const

type MeasureId = (typeof MEASURES)[number]['id']

type WeeklyStatsCardProps = {
  weeks: WeeklyStatsPoint[]
  totals: TrainingTotals
}

/** Séries ou volume par semaine ; la mesure par défaut suit la façon de s'entraîner. */
export function WeeklyStatsCard({ weeks, totals }: WeeklyStatsCardProps) {
  const [chosen, setChosen] = useState<MeasureId | null>(null)
  const mostlyLoaded = totals.loadedSets > 0 && totals.loadedSets * 2 >= totals.sets
  const measure = MEASURES.find(({ id }) => id === (chosen ?? (mostlyLoaded ? 'volume' : 'sets')))!

  return (
    <Card data-testid="weekly-stats-card">
      <CardHeader>
        <CardTitle className="font-display font-black">Entraînement par semaine</CardTitle>
        <CardDescription>
          {measure.id === 'sets'
            ? 'Séries de travail, hors échauffement.'
            : 'Charge externe × reps, hors échauffement.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {weeks.length > 0 ? (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Mesure par semaine">
              {MEASURES.map(({ id, label }) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant="tonal"
                  aria-pressed={id === measure.id}
                  className={cn(
                    'min-h-11 px-3',
                    id === measure.id && 'outline outline-2 outline-accent-ui text-brand-accent',
                  )}
                  onClick={() => setChosen(id)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <ChartFigure
              summary={summarizeTrend({
                title: `${measure.label} par semaine`,
                unit: measure.unit,
                points: weeks.map((week) => ({ label: week.label, value: week[measure.id] })),
              })}
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeks}>
                    <CartesianGrid vertical={false} stroke="var(--line)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text2)' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text2)' }} />
                    <Tooltip
                      cursor={{ fill: 'var(--surface2)' }}
                      contentStyle={{
                        background: 'var(--surface2)',
                        border: '1px solid var(--line-strong)',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                      itemStyle={{ color: 'var(--text)' }}
                      labelFormatter={(label) => `Semaine du ${String(label)}`}
                      formatter={(value) => [
                        `${Number(value).toLocaleString('fr-FR')} ${measure.unit}`,
                        measure.label,
                      ]}
                    />
                    <Bar dataKey={measure.id} fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartFigure>
          </>
        ) : (
          <div className="space-y-4" data-testid="stats-empty">
            <p className="text-sm text-muted-foreground">
              Aucune séance enregistrée pour le moment. Vos volumes et records apparaîtront ici après
              votre première séance.
            </p>
            <Button variant="pill" asChild>
              <Link to="/app/workout/active">Démarrer une séance</Link>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
