import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo } from 'react'

import { ExerciseStatsPanel } from '@/components/stats/ExerciseStatsPanel'
import { StrengthLevelCard } from '@/components/strength/StrengthLevelCard'
import { PremiumGate } from '@/components/subscription/PremiumGate'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/design-system'
import { useEntitlement } from '@/hooks/useSubscription'
import { useStatsWorkouts } from '@/hooks/useStatsWorkouts'
import { useAllExercises, useExerciseMergeMap } from '@/hooks/useExercises'
import { buildExerciseMergeMap, resolveMergeRoot } from '@/lib/workout/exercise-merge-map'
import { useExerciseDisplayName } from '@/hooks/useExerciseDisplayName'
import { useExerciseCatalogStats } from '@/hooks/useExerciseCatalogStats'
import {
  findExerciseInCatalog,
  resolveStatsEquipment,
  type StatsPeriod,
} from '@/lib/stats/exercise-progression'
import { ExerciseEquipmentChips } from '@/components/workout/ExerciseEquipmentChips'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'
import { exercisePeriodToStatsWorkoutFetchPeriod } from '@/lib/stats/stats-workout-period'
import { markStatsScrollToFeatured } from '@/lib/stats/scroll-to-featured'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import { strengthCatalogName } from '@/lib/strength/strength-level'
import { describeActionError } from '@/lib/ui/query-error'

type ExerciseStatsSearch = {
  period?: StatsPeriod
  from?: 'featured'
  /** Instance affichée ; absent ou inconnu → dernier équipement utilisé. */
  equipment?: string
}

export const Route = createFileRoute('/app/stats/exercises/$exerciseId')({
  validateSearch: (search: Record<string, unknown>): ExerciseStatsSearch => {
    const period = search.period
    const validated: ExerciseStatsSearch = {}

    if (period === '3m' || period === 'month' || period === 'year' || period === 'all') {
      validated.period = period
    } else {
      validated.period = '3m'
    }

    if (search.from === 'featured') {
      validated.from = 'featured'
    }

    if (typeof search.equipment === 'string' && search.equipment.trim() !== '') {
      validated.equipment = search.equipment.trim().toLowerCase()
    }

    return validated
  },
  component: ExerciseStatsDetailPage,
})

function ExerciseStatsDetailPage() {
  const { exerciseId } = Route.useParams()
  const { period = '3m', from, equipment: requestedEquipment } = Route.useSearch()
  const navigate = useNavigate()
  const { workouts, isLoading, error } = useStatsWorkouts(
    exercisePeriodToStatsWorkoutFetchPeriod(period),
  )
  const { data: allExercises = [] } = useAllExercises()
  const { data: mergeRows = [] } = useExerciseMergeMap()

  // Ancien id fusionné : redirection vers la racine, équipement figé en filtre.
  useEffect(() => {
    if (mergeRows.length === 0) {
      return
    }
    const mergeMap = buildExerciseMergeMap(mergeRows)
    const root = resolveMergeRoot(exerciseId, mergeMap)
    if (root === exerciseId) {
      return
    }
    const frozenEquipment = mergeMap.get(exerciseId)?.oldEquipment ?? undefined
    void navigate({
      to: '/app/stats/exercises/$exerciseId',
      params: { exerciseId: root },
      search: { period, from, equipment: requestedEquipment ?? frozenEquipment },
      replace: true,
    })
  }, [exerciseId, from, mergeRows, navigate, period, requestedEquipment])

  const catalog = useExerciseCatalogStats(workouts)
  const catalogEntry = useMemo(
    () => findExerciseInCatalog(catalog, exerciseId),
    [catalog, exerciseId],
  )
  const equipmentUsage = catalogEntry?.equipmentPerformances ?? []
  const selectedEquipment = resolveStatsEquipment(equipmentUsage, requestedEquipment)

  const exerciseMeta = useMemo(() => {
    if (catalogEntry) {
      return catalogEntry
    }

    const fromCatalog = allExercises.find((exercise) => exercise.id === exerciseId)
    if (!fromCatalog) {
      return null
    }

    return {
      exerciseId: fromCatalog.id,
      name: fromCatalog.name,
      nameFr: fromCatalog.name_fr ?? null,
      muscleGroup: fromCatalog.muscle_group,
      equipment: fromCatalog.equipment,
      sessionCount: 0,
      lastDate: '',
      currentPerformance: null,
    }
  }, [allExercises, catalogEntry, exerciseId])

  // Copie modifiée : c'est l'original public qui désigne le mouvement.
  const strengthExerciseName = useMemo(() => {
    const exercise = allExercises.find((item) => item.id === exerciseId)
    if (!exercise || (selectedEquipment ?? exercise.equipment) !== 'barbell') {
      return null
    }
    const forkedFrom = allExercises.find((item) => item.id === exercise.forked_from_id)
    return strengthCatalogName({ ...exercise, forked_from: forkedFrom })
  }, [allExercises, exerciseId, selectedEquipment])

  const displayExerciseName = useExerciseDisplayName(
    exerciseMeta?.name,
    exerciseMeta?.nameFr,
    exerciseMeta?.exerciseId ?? exerciseId,
  )
  const { entitled: hasAdvancedStats } = useEntitlement('advanced_stats')

  useEffect(() => {
    if (from === 'featured') {
      markStatsScrollToFeatured()
    }
  }, [from])

  function navigateWith(next: { period: StatsPeriod; equipment: string | null }) {
    void navigate({
      to: '/app/stats/exercises/$exerciseId',
      params: { exerciseId },
      search: {
        period: next.period,
        ...(from === 'featured' ? { from: 'featured' as const } : {}),
        ...(next.equipment ? { equipment: next.equipment } : {}),
      },
      replace: true,
    })
  }

  function setPeriod(next: StatsPeriod) {
    navigateWith({ period: next, equipment: requestedEquipment ? selectedEquipment : null })
  }

  function setEquipment(next: string) {
    navigateWith({ period, equipment: next })
  }

  return (
    <div className="space-y-4 pb-8">
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link
          to="/app/sessions"
          search={{ tab: 'stats' }}
          onClick={() => {
            if (from === 'featured') {
              markStatsScrollToFeatured()
            }
          }}
        >
          <ArrowLeft className="size-4" />
          Statistiques
        </Link>
      </Button>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : null}

      {error ? (
        <p className="text-sm text-destructive">
          {describeActionError(error, 'Erreur de chargement')}
        </p>
      ) : null}

      {!isLoading && !error && exerciseMeta ? (
        <>
          <PageHeader
            eyebrow="Exercice"
            title={displayExerciseName || exerciseMeta.name}
            description={
              [
                MUSCLE_GROUP_LABELS[normalizeMuscleGroup(exerciseMeta.muscleGroup)],
                equipmentUsage.length < 2
                  ? formatEquipmentLabel(selectedEquipment ?? exerciseMeta.equipment)
                  : null,
                catalogEntry
                  ? `${catalogEntry.sessionCount} séance${catalogEntry.sessionCount > 1 ? 's' : ''}`
                  : 'Jamais réalisé',
              ]
                .filter(Boolean)
                .join(' · ')
            }
          />

          {equipmentUsage.length >= 2 ? (
            <div data-testid="exercise-stats-equipment-chips">
              <ExerciseEquipmentChips
                options={equipmentUsage.map((entry) => entry.equipment)}
                selectedEquipment={selectedEquipment}
                onSelect={setEquipment}
              />
            </div>
          ) : null}

          {strengthExerciseName ? (
            <StrengthLevelCard exerciseCatalogName={strengthExerciseName} />
          ) : null}

          <PremiumGate
            entitled={hasAdvancedStats}
            overlayPosition="top"
            blurStrength="strong"
            title="Statistiques avancées"
            description="Passez en Premium pour débloquer les graphiques détaillés et l’historique complet par exercice."
          >
            <ExerciseStatsPanel
              exerciseId={exerciseId}
              equipment={selectedEquipment}
              period={period}
              onPeriodChange={setPeriod}
              showSummaryLine={false}
            />
          </PremiumGate>
        </>
      ) : null}

      {!isLoading && !error && !exerciseMeta ? (
        <p className="text-sm text-destructive">Exercice introuvable.</p>
      ) : null}
    </div>
  )
}
