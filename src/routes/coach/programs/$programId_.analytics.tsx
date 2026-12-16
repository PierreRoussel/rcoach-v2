import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { Button } from '@/components/ui/button'
import { PageHeader } from '@/design-system'
import { useProgram } from '@/hooks/useCoach'
import { PrescriptionOutcomesTile } from '@/components/coach/insights/PrescriptionOutcomesTile'
import { useProgramWorkouts } from '@/hooks/useCoachPrograms'
import {
  computeSetsPerFortnight,
  computeTonnageTimeline,
  computeWeeklyMuscleGroups,
} from '@/lib/coach/program-analytics'
import { MUSCLE_GROUP_LABELS, RADAR_MUSCLE_GROUPS } from '@/lib/stats/muscle-groups'

export const Route = createFileRoute('/coach/programs/$programId_/analytics')({
  component: ProgramAnalyticsPage,
})

function ProgramAnalyticsPage() {
  const { programId } = Route.useParams()
  const { data: program, isLoading, error } = useProgram(programId)
  const { data: workouts = [] } = useProgramWorkouts(programId)

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Chargement…</p>
  }

  if (error || !program) {
    return (
      <p className="text-sm text-destructive">
        {error instanceof Error ? error.message : 'Programme introuvable.'}
      </p>
    )
  }

  const sessions = (program.program_sessions ?? []).map((session) => ({
    id: session.id,
    week_index: session.week_index,
    day_of_week: session.day_of_week,
    workout_template_id: session.workout_template_id,
    sort_order: session.sort_order,
    template_snapshot: session.template_snapshot,
  }))

  const muscleRows = computeWeeklyMuscleGroups(sessions)
  const fortnightRows = computeSetsPerFortnight(sessions, workouts)
  const tonnageRows = computeTonnageTimeline(sessions, workouts)

  const muscleChartData = muscleRows.map((row) => {
    const entry: Record<string, string | number> = {
      week: row.week,
    }
    for (const group of RADAR_MUSCLE_GROUPS) {
      entry[group] = row[group]
    }
    return entry
  })

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/coach/programs/$programId" params={{ programId }} search={{}}>
          <ArrowLeft className="size-4" />
          {program.name}
        </Link>
      </Button>

      <PageHeader
        eyebrow="Analytics programme"
        title={program.name}
        description="Prévisionnel (prescription) et réalisé lorsque des séances sont liées."
      />

      <div className="rcp rcp-coach">
        <div className="rcp-cgrid">
          <PrescriptionOutcomesTile programId={programId} />
        </div>
      </div>

      <section className="rounded-[20px] bg-surface p-5">
        <h2 className="text-base font-bold">Groupes musculaires / semaine</h2>
        <p className="mb-3 text-sm text-text2">Séries de travail prescrites par semaine.</p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={muscleChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis dataKey="week" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              {RADAR_MUSCLE_GROUPS.map((group) => (
                <Bar
                  key={group}
                  dataKey={group}
                  name={MUSCLE_GROUP_LABELS[group]}
                  stackId="muscles"
                  fill="var(--brand-accent)"
                  fillOpacity={0.35 + RADAR_MUSCLE_GROUPS.indexOf(group) * 0.08}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-[20px] bg-surface p-5">
        <h2 className="text-base font-bold">Séries / 2 semaines</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={fortnightRows}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis dataKey="period" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="plannedSets" name="Prévu" fill="var(--sage)" />
              <Bar dataKey="realizedSets" name="Réalisé" fill="var(--brand-accent)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-[20px] bg-surface p-5">
        <h2 className="text-base font-bold">Tonnage dans le temps</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={tonnageRows}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis dataKey="week" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="plannedTonnage"
                name="Prévu (kg·reps)"
                stroke="var(--sage)"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="realizedTonnage"
                name="Réalisé"
                stroke="var(--brand-accent)"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  )
}