import { Link } from '@tanstack/react-router'
import { Activity, Dumbbell, FileUp, Play, Search, TrendingUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { AthleteEmptyState } from '@/components/app/AthleteEmptyState'
import { WorkoutCalendarPanel } from '@/components/schedule/CalendarDayDetail'
import { BodyHeatmap } from '@/components/stats/BodyHeatmap'
import { ExerciseSearchDrawer } from '@/components/stats/ExerciseSearchDrawer'
import { MuscleRadarChart } from '@/components/stats/MuscleRadarChart'
import { MuscleZoneInsights } from '@/components/stats/MuscleZoneInsights'
import { WeeklyStatsCard } from '@/components/stats/WeeklyStatsCard'
import { StrengthLevelCard } from '@/components/strength/StrengthLevelCard'
import { StatsPeriodSelector } from '@/components/stats/StatsPeriodSelector'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { StatsSummaryCard } from '@/components/stats/StatsSummaryCard'
import { PremiumGate } from '@/components/subscription/PremiumGate'
import { useDetailedStats } from '@/hooks/useDetailedStats'
import { useEntitlement } from '@/hooks/useSubscription'
import { useExerciseCatalogStats } from '@/hooks/useExerciseCatalogStats'
import { useStatsWorkouts } from '@/hooks/useStatsWorkouts'
import { useMyLastCompletedWorkout } from '@/hooks/useWorkouts'
import { STATS_FIRST_RUN_COPY, hasNeverTrained } from '@/lib/app/athlete-first-run'
import type { StatsWorkoutPeriod } from '@/lib/stats/stats-workout-period'
import {
  consumeStatsScrollToFeatured,
  scrollElementIntoViewWhenReady,
} from '@/lib/stats/scroll-to-featured'
import { cn } from '@/lib/utils'
import { useTabPanelActive } from '@/components/sessions/tab-panel-active-context'
import { describeActionError } from '@/lib/ui/query-error'

type StatsDashboardProps = {
  className?: string
}

export function StatsDashboard({ className }: StatsDashboardProps) {
  const featuredSectionRef = useRef<HTMLDivElement>(null)
  const isTabActive = useTabPanelActive()
  const [period, setPeriod] = useState<StatsWorkoutPeriod>('3m')
  const { entitled: hasAdvancedStats } = useEntitlement('advanced_stats')
  const {
    workouts,
    isLoading,
    isLoadingAll,
    error,
  } = useStatsWorkouts(period)
  const exerciseCatalog = useExerciseCatalogStats(workouts)
  const [searchOpen, setSearchOpen] = useState(false)
  const {
    weeklyStats,
    radarData,
    bodyIntensities,
    topByZone,
    totals,
    totalSessions,
    activeZones,
  } = useDetailedStats(workouts)

  const hasData = workouts.length > 0
  const showsReps = totals.volume === 0 && totals.reps > 0
  const lastWorkout = useMyLastCompletedWorkout()
  // Aucune séance jamais terminée : un état vide au lieu de compteurs à 0 et de graphiques vides.
  const neverTrained =
    !hasData &&
    hasNeverTrained({
      loading: lastWorkout.isLoading,
      error: lastWorkout.error,
      lastWorkout: lastWorkout.data,
    })

  useEffect(() => {
    if (!isTabActive || !hasData || !consumeStatsScrollToFeatured()) {
      return
    }

    return scrollElementIntoViewWhenReady(() => featuredSectionRef.current)
  }, [hasData, isTabActive])

  return (
    <div className={cn('space-y-4', className)}>
      {isLoading || isLoadingAll ? (
        <p className="text-sm text-muted-foreground">
          {isLoading
            ? 'Chargement…'
            : `Chargement de l'historique (${workouts.length} séance${workouts.length > 1 ? 's' : ''})...`}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-destructive">
          {describeActionError(error, 'Erreur de chargement')}
        </p>
      ) : null}

      {!isLoading && !isLoadingAll && !error && neverTrained ? (
        <AthleteEmptyState
          variant="card"
          title={STATS_FIRST_RUN_COPY.title}
          help={{ slug: 'historique-records', label: 'historique et records' }}
          testId="stats-first-run"
          actions={
            <>
              <Button variant="pill" asChild>
                <Link to="/app/workout/active">
                  <Play className="size-5" aria-hidden />
                  Démarrer une séance
                </Link>
              </Button>
              <Button variant="soft" asChild>
                <Link to="/app/import">
                  <FileUp className="size-4" aria-hidden />
                  Importer depuis Hevy ou Strong
                </Link>
              </Button>
            </>
          }
        >
          {STATS_FIRST_RUN_COPY.body}
        </AthleteEmptyState>
      ) : null}

      {/* Gratuit, hors de PremiumGate. Masqué tant qu'aucune séance n'est enregistrée. */}
      {hasData || (!lastWorkout.isLoading && !neverTrained) ? (
        <>
          <section className="flex items-center gap-4 rounded-[20px] bg-surface px-5 py-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h2 className="m-0 text-base font-bold">Ma semaine</h2>
              <p className="m-0 text-sm leading-5 text-text2">
                Séances, records et repas, à partager en image.
              </p>
            </div>
            <Button variant="define" asChild>
              <Link to="/app/week-recap">
                Voir<span className="sr-only"> ma semaine</span>
              </Link>
            </Button>
          </section>
          <StrengthLevelCard />
        </>
      ) : null}

      {!isLoading && !isLoadingAll && !error && !neverTrained ? (
        <PremiumGate
          entitled={hasAdvancedStats}
          overlayPosition="top"
          title="Statistiques avancées"
          description="Débloquez les graphiques détaillés, la heatmap musculaire et l’analyse complète de votre progression."
        >
          <div className="space-y-4">
          <StatsPeriodSelector value={period} onChange={setPeriod} />

          <div className="grid grid-cols-2 gap-4">
            <StatsSummaryCard
              icon={<Activity className="size-4 stroke-[2.25]" />}
              value={String(totalSessions)}
              label="Séances"
              sub="total enregistrées"
              tone="primary"
            />
            <StatsSummaryCard
              icon={<TrendingUp className="size-4 stroke-[2.25]" />}
              value={Math.round(showsReps ? totals.reps : totals.volume).toLocaleString('fr-FR')}
              label={showsReps ? 'Reps' : 'Volume'}
              sub={showsReps ? 'total hors échauffement' : 'kg × reps, charge externe'}
              tone="secondary"
            />
          </div>

          <StatsSummaryCard
            icon={<Dumbbell className="size-4 stroke-[2.25]" />}
            value={String(activeZones)}
            label="Zones actives"
            sub="groupes musculaires travaillés"
            tone="accent"
            className="w-full"
          />

          <ExerciseSearchDrawer
            catalog={exerciseCatalog}
            open={searchOpen}
            onOpenChange={setSearchOpen}
          />

          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="font-display font-black">Calendrier</CardTitle>
                  <CardDescription>
                    Jours avec séance réalisée ou planifiée.
                  </CardDescription>
                </div>
                <Button variant="soft" size="sm" asChild>
                  <Link to="/app/planning">Planning</Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <WorkoutCalendarPanel mode="compact" />
            </CardContent>
          </Card>

          <WeeklyStatsCard weeks={weeklyStats} totals={totals} />

          {hasData ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="font-display font-black">
                    Carte musculaire
                  </CardTitle>
                  <CardDescription>
                    Zones les plus sollicitées, en nombre de séries. Plus foncé = plus
                    travaillé.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <BodyHeatmap intensities={bodyIntensities} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="font-display font-black">
                    Profil en étoile
                  </CardTitle>
                  <CardDescription>
                    Comparaison relative des zones musculaires les plus entraînées.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <MuscleRadarChart data={radarData} />
                </CardContent>
              </Card>

              <Card
                ref={featuredSectionRef}
                id="stats-featured-exercises"
                className="scroll-mt-20"
              >
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="font-display font-black">
                        Exercice phare par zone
                      </CardTitle>
                      <CardDescription>
                        L&apos;exo le plus utilisé par muscle, avec sa meilleure performance.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="soft"
                      size="sm"
                      className="shrink-0"
                      onClick={() => setSearchOpen(true)}
                    >
                      <Search className="size-4" />
                      Autre
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <MuscleZoneInsights zones={topByZone} />
                </CardContent>
              </Card>
            </>
          ) : null}
          </div>
        </PremiumGate>
      ) : null}
    </div>
  )
}
