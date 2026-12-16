import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { ExerciseStatsPanel } from '@/components/stats/ExerciseStatsPanel'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import type { StatsPeriod } from '@/lib/stats/exercise-progression'
import { useExerciseDisplayName } from '@/hooks/useExerciseDisplayName'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'

export type ExerciseStatsDrawerTarget = {
  exerciseId: string
  exerciseName: string
  exerciseNameFr?: string | null
  muscleGroup?: string | null
  equipment?: string | null
}

type ExerciseStatsDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  exercise: ExerciseStatsDrawerTarget | null
}

export function ExerciseStatsDrawer({
  open,
  onOpenChange,
  exercise,
}: ExerciseStatsDrawerProps) {
  const [period, setPeriod] = useState<StatsPeriod>('3m')

  useEffect(() => {
    if (open) {
      setPeriod('3m')
    }
  }, [open, exercise?.exerciseId])

  const muscleLabel = exercise?.muscleGroup
    ? MUSCLE_GROUP_LABELS[normalizeMuscleGroup(exercise.muscleGroup)]
    : null
  const displayExerciseName = useExerciseDisplayName(
    exercise?.exerciseName,
    exercise?.exerciseNameFr,
    exercise?.exerciseId,
  )

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="flex max-h-[92vh] flex-col overflow-hidden rounded-t-2xl px-0">
        <DrawerHeader className="shrink-0 px-4 pb-2 text-left">
          <div className="flex items-center justify-between gap-3">
            <DrawerTitle className="min-w-0 flex-1 font-display font-black">
              {displayExerciseName || 'Statistiques'}
            </DrawerTitle>
            {exercise ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-11 shrink-0 px-3 text-brand-accent"
                asChild
              >
                <Link
                  to="/app/stats/exercises/$exerciseId"
                  params={{ exerciseId: exercise.exerciseId }}
                  search={{
                    period,
                    ...(exercise.equipment
                      ? { equipment: normalizeInstanceEquipment(exercise.equipment) }
                      : {}),
                  }}
                  onClick={() => onOpenChange(false)}
                >
                  Voir plus
                </Link>
              </Button>
            ) : null}
          </div>
          <DrawerDescription>
            {[muscleLabel, exercise?.equipment].filter(Boolean).join(' · ') ||
              "Progression et historique de l'exercice"}
          </DrawerDescription>
        </DrawerHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          {exercise ? (
            <ExerciseStatsPanel
              exerciseId={exercise.exerciseId}
              equipment={exercise.equipment ?? null}
              fallbackName={displayExerciseName || exercise.exerciseName}
              fallbackMuscleGroup={exercise.muscleGroup}
              fallbackEquipment={exercise.equipment}
              period={period}
              onPeriodChange={setPeriod}
              layout="drawer"
              showSummaryLine={false}
            />
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
