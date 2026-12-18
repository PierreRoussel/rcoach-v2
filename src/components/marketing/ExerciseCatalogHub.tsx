import { Link } from '@tanstack/react-router'

import { HumanBodyHeatmap } from '@/components/stats/BodyHeatmap'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { exerciseSlugFr } from '@/lib/seo/exercise-slugs'
import {
  CATALOG_MUSCLE_GROUPS,
  muscleGroupSlug,
  publicMuscleGroupLabel,
} from '@/lib/seo/muscle-group-slugs'
import {
  publicExerciseDisplayName,
  type PublicExerciseCatalogItem,
} from '@/lib/seo/public-exercise-catalog'
import type { MuscleGroup } from '@/lib/workout/exercise-meta'
import { cn } from '@/lib/utils'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'

type ExerciseCatalogHubProps = {
  exercises: PublicExerciseCatalogItem[]
  selectedGroupSlug: string | null
  onSelectGroupSlug: (slug: string | null) => void
  /** Total des fiches du groupe sélectionné (toutes pages chargées). */
  groupTotal?: number | null
  /** « Tous les groupes » : d'autres pages restent à charger. */
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  className?: string
}

function catalogIntensities(selectedGroupSlug: string | null) {
  const intensities: Record<string, number> = {}
  if (!selectedGroupSlug) {
    return intensities
  }

  const group = CATALOG_MUSCLE_GROUPS.find(
    (item) => muscleGroupSlug(item) === selectedGroupSlug,
  )
  if (group) {
    intensities[group] = 1
  }

  return intensities
}

export function ExerciseCatalogHub({
  exercises,
  selectedGroupSlug,
  onSelectGroupSlug,
  groupTotal = null,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  className,
}: ExerciseCatalogHubProps) {
  const visible = selectedGroupSlug
    ? exercises.filter(
        (item) => muscleGroupSlug(item.muscleGroup) === selectedGroupSlug,
      )
    : exercises

  const selectedMuscleGroup = selectedGroupSlug
    ? CATALOG_MUSCLE_GROUPS.find(
        (group) => muscleGroupSlug(group) === selectedGroupSlug,
      )
    : null

  return (
    <div className={cn('space-y-8', className)}>
      <div className="flex gap-3 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={() => onSelectGroupSlug(null)}
          className={cn(
            'shrink-0 rounded-xl px-4 py-3 text-sm font-semibold transition-colors',
            selectedGroupSlug == null
              ? 'bg-surface2 text-brand-accent'
              : 'bg-surface text-text2',
          )}
        >
          Tous les groupes
        </button>
        {CATALOG_MUSCLE_GROUPS.map((group) => {
          const slug = muscleGroupSlug(group)
          return (
            <button
              key={group}
              type="button"
              onClick={() => onSelectGroupSlug(slug)}
              className={cn(
                'shrink-0 rounded-xl px-4 py-3 text-sm font-semibold transition-colors',
                selectedGroupSlug === slug
                  ? 'bg-surface2 text-brand-accent'
                  : 'bg-surface text-text2',
              )}
            >
              {publicMuscleGroupLabel(group)}
            </button>
          )
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,320px)_1fr]">
        <HumanBodyHeatmap
          intensities={catalogIntensities(selectedGroupSlug)}
          selectedIntensityKey={selectedMuscleGroup ?? null}
          onIntensityKeyClick={(key) =>
            onSelectGroupSlug(muscleGroupSlug(key as MuscleGroup))
          }
          showLegend
          legendVariant="exercise"
          compact
        />

        <div className="space-y-3" data-testid="exercise-catalog-list">
          {selectedMuscleGroup && groupTotal != null ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="text-text2" data-testid="exercise-catalog-count">
                {groupTotal} fiche{groupTotal > 1 ? 's' : ''} —{' '}
                {publicMuscleGroupLabel(selectedMuscleGroup)}
              </p>
              <Link
                to="/exercices/$group"
                params={{ group: muscleGroupSlug(selectedMuscleGroup) }}
                className="font-semibold text-brand-accent hover:underline"
              >
                Page du groupe
              </Link>
            </div>
          ) : null}
          {visible.length === 0 ? (
            <p className="rounded-[20px] bg-surface p-5 text-sm text-text2">
              Aucun exercice public pour ce filtre pour le moment.
            </p>
          ) : (
            visible.map((exercise) => {
              const label = publicExerciseDisplayName(exercise)
              const group = muscleGroupSlug(exercise.muscleGroup)
              const slug =
                exercise.catalogSlug ??
                exerciseSlugFr({
                  name: exercise.name,
                  name_fr: exercise.nameFr,
                })
              return (
                <Link
                  key={exercise.id}
                  to="/exercices/$group/$slug"
                  params={{ group, slug }}
                  className="block rounded-[20px] bg-surface p-4 transition-colors hover:bg-surface2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-text">
                        {label}
                      </p>
                      <p className="mt-1 text-sm text-text2">
                        {publicMuscleGroupLabel(exercise.muscleGroup)}
                      </p>
                    </div>
                    <Pill tone="default">{formatEquipmentLabel(exercise.equipment)}</Pill>
                  </div>
                </Link>
              )
            })
          )}
          {hasMore && !selectedGroupSlug && onLoadMore ? (
            <Button
              type="button"
              variant="soft"
              className="w-full"
              onClick={onLoadMore}
              disabled={loadingMore}
            >
              {loadingMore ? 'Chargement…' : 'Afficher plus de fiches'}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}