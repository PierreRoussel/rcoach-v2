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

import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { Button } from '@/components/ui/button'
import { ChartFigure, PageHeader } from '@/design-system'
import { useProgram } from '@/hooks/useCoach'
import { PrescriptionOutcomesTile } from '@/components/coach/insights/PrescriptionOutcomesTile'
import { useProgramWorkouts } from '@/hooks/useCoachPrograms'
import {
  computeSetsPerFortnight,
  computeTonnageTimeline,
  computeWeeklyMuscleGroups,
} from '@/lib/coach/program-analytics'
import { MUSCLE_GROUP_LABELS, RADAR_MUSCLE_GROUPS } from '@/lib/stats/muscle-groups'
import { summarizeDistribution, summarizeTrend } from '@/lib/ui/chart-summary'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/coach/programs/$programId_/analytics')({
  component: ProgramAnalyticsPage,
})

/** Une couleur de jeton par groupe (la légende nomme chaque groupe : jamais la couleur seule). */
const MUSCLE_GROUP_FILLS = [
  'var(--brand-accent)',
  'var(--sage)',
  'var(--carb)',
  'var(--prot)',
  'var(--fat)',
  'var(--flame)',
  'var(--text2)',
  'var(--text3)',
] as const

const REALIZED_PENDING_HINT = 'Le réalisé apparaîtra dès la première séance du client.'

function ProgramAnalyticsPage() {
  const { programId } = Route.useParams()
  const { data: program, isLoading, error } = useProgram(programId)
  const { data: workouts = [] } = useProgramWorkouts(programId)

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Chargement…</p>
  }

  if (error || !program) {
    return (
      <CoachDeadEnd to="/coach/programs" actionLabel="Retour aux programmes" tone="error">
        {describeActionError(error, 'Programme introuvable.')}
      </CoachDeadEnd>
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
      <CoachPageTitle title={`Statistiques · ${program.name}`} />
      <Button variant="tonal" size="sm" className="max-w-full rounded-full" asChild>
        <Link to="/coach/programs/$programId" params={{ programId }} search={{}}>
          <ArrowLeft className="size-4 shrink-0" />
          <span className="truncate">{program.name}</span>
        </Link>
      </Button>

      <PageHeader
        eyebrow="Statistiques du programme"
        title={program.name}
        description="Prévisionnel (prescription) et réalisé lorsque des séances sont liées."
      />

      <div className="rcp rcp-coach">
        <div className="rcp-cgrid">
          <PrescriptionOutcomesTile programId={programId} />
        </div>
      </div>

      {sessions.length === 0 ? (
        <section
          className="space-y-3 rounded-[20px] bg-surface p-5"
          data-testid="program-analytics-empty"
        >
          <h2 className="text-base font-bold">Aucune séance prévue</h2>
          <p className="text-sm text-text2">
            Ajoutez des séances au calendrier pour voir la répartition prévue.
          </p>
          <Button variant="tonal" size="sm" asChild>
            <Link to="/coach/programs/$programId" params={{ programId }} search={{}}>
              Ouvrir le programme
            </Link>
          </Button>
        </section>
      ) : (
        <>
          <section className="rounded-[20px] bg-surface p-5">
            <h2 className="text-base font-bold">Groupes musculaires / semaine</h2>
            <p className="mb-3 text-sm text-text2">Séries de travail prescrites par semaine.</p>
            <ChartFigure
              summary={summarizeDistribution({
                title: 'Séries prescrites par groupe musculaire, toutes semaines',
                items: RADAR_MUSCLE_GROUPS.map((group) => ({
                  label: MUSCLE_GROUP_LABELS[group],
                  value: muscleRows.reduce((sum, row) => sum + row[group], 0),
                })),
              })}
              table={{
                headers: ['Semaine', ...RADAR_MUSCLE_GROUPS.map((group) => MUSCLE_GROUP_LABELS[group])],
                rows: muscleRows.map((row) => [row.week, ...RADAR_MUSCLE_GROUPS.map((group) => row[group])]),
              }}
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={muscleChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                    <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {RADAR_MUSCLE_GROUPS.map((group, index) => (
                      <Bar
                        key={group}
                        dataKey={group}
                        name={MUSCLE_GROUP_LABELS[group]}
                        stackId="muscles"
                        fill={MUSCLE_GROUP_FILLS[index % MUSCLE_GROUP_FILLS.length]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartFigure>
          </section>

          <section className="rounded-[20px] bg-surface p-5">
            <h2 className="text-base font-bold">Séries / 2 semaines</h2>
            {workouts.length === 0 ? (
              <p className="mb-3 text-sm text-text2">{REALIZED_PENDING_HINT}</p>
            ) : null}
            <ChartFigure
              summary={`Séries sur ${fortnightRows.length} périodes de 2 semaines : ${fortnightRows.reduce((sum, row) => sum + row.plannedSets, 0)} prévues, ${fortnightRows.reduce((sum, row) => sum + row.realizedSets, 0)} réalisées.`}
              table={{
                headers: ['Période', 'Prévu', 'Réalisé'],
                rows: fortnightRows.map((row) => [row.period, row.plannedSets, row.realizedSets]),
              }}
            >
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
            </ChartFigure>
          </section>

          <section className="rounded-[20px] bg-surface p-5">
            <h2 className="text-base font-bold">Tonnage dans le temps</h2>
            {workouts.length === 0 ? (
              <p className="mb-3 text-sm text-text2">{REALIZED_PENDING_HINT}</p>
            ) : null}
            <ChartFigure
              summary={[
                summarizeTrend({
                  title: 'Tonnage prévu',
                  unit: 'kg·reps',
                  points: tonnageRows.map((row) => ({ label: row.week, value: row.plannedTonnage })),
                }),
                summarizeTrend({
                  title: 'Tonnage réalisé',
                  unit: 'kg·reps',
                  points: tonnageRows.map((row) => ({ label: row.week, value: row.realizedTonnage })),
                }),
              ].join(' ')}
              table={{
                headers: ['Semaine', 'Prévu (kg·reps)', 'Réalisé (kg·reps)'],
                rows: tonnageRows.map((row) => [row.week, row.plannedTonnage, row.realizedTonnage]),
              }}
            >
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
            </ChartFigure>
          </section>
        </>
      )}
    </div>
  )
}