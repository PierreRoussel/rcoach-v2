import { Replace } from 'lucide-react'

import { ExerciseEquipmentChips } from '@/components/workout/ExerciseEquipmentChips'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useMemo } from 'react'

import { useAllExercises } from '@/hooks/useExercises'
import { catalogEquipmentOptionsForLine } from '@/lib/workout/exercise-instance-key'
import {
  EXERCISE_TRACKING_MODE_OPTIONS,
  normalizeExerciseTrackingMode,
  type ExerciseTrackingMode,
} from '@/lib/workout/exercise-tracking'

export type ExerciseInstanceEditTarget = {
  exerciseId: string
  exerciseName: string
  exerciseNameFr?: string | null
  equipment: string | null
  trackingMode?: string | null
  defaultRestSeconds: number
}

type ExerciseInstanceEditSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  target: ExerciseInstanceEditTarget | null
  onEquipmentChange: (equipment: string) => void
  onTrackingModeChange?: (trackingMode: ExerciseTrackingMode) => void
  onRestChange: (restSeconds: number) => void
  onReplace?: () => void
}

export function ExerciseInstanceEditSheet({
  open,
  onOpenChange,
  target,
  onEquipmentChange,
  onTrackingModeChange,
  onRestChange,
  onReplace,
}: ExerciseInstanceEditSheetProps) {
  const { data: catalog = [] } = useAllExercises({ enabled: open })
  const equipmentOptions = useMemo(() => {
    if (!target) {
      return []
    }
    return catalogEquipmentOptionsForLine(
      target.exerciseId,
      catalog,
      target.equipment,
    )
  }, [catalog, target])

  const trackingMode = normalizeExerciseTrackingMode(target?.trackingMode)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl px-4 pb-8">
        <SheetHeader className="text-left">
          <SheetTitle className="font-display font-black">
            {target ? (
              <DisplayExerciseName
                name={target.exerciseName}
                nameFr={target.exerciseNameFr}
                exerciseId={target.exerciseId}
              />
            ) : (
              'Modifier l\'exercice'
            )}
          </SheetTitle>
          <SheetDescription>
            Équipement, méthode de suivi, repos et remplacement du mouvement.
          </SheetDescription>
        </SheetHeader>

        {target ? (
          <div className="mt-4 space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Équipement
              </p>
              <ExerciseEquipmentChips
                options={equipmentOptions}
                selectedEquipment={target.equipment}
                onSelect={onEquipmentChange}
              />
            </div>

            {onTrackingModeChange ? (
              <div className="space-y-2">
                <Label htmlFor="instance-tracking-mode">Méthode de suivi</Label>
                <select
                  id="instance-tracking-mode"
                  className="flex h-9 w-full rounded-xl border border-border bg-input-background px-3 text-sm"
                  value={trackingMode}
                  onChange={(event) =>
                    onTrackingModeChange(
                      event.target.value as ExerciseTrackingMode,
                    )
                  }
                >
                  {EXERCISE_TRACKING_MODE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="instance-rest-seconds">Repos entre séries (s)</Label>
              <Input
                id="instance-rest-seconds"
                type="number"
                min={0}
                className="rounded-xl"
                value={target.defaultRestSeconds}
                onChange={(event) => {
                  const value = Number.parseInt(event.target.value, 10)
                  if (Number.isFinite(value)) {
                    onRestChange(Math.max(0, value))
                  }
                }}
              />
            </div>

            {onReplace ? (
              <Button type="button" variant="outline" className="w-full rounded-xl" onClick={onReplace}>
                <Replace className="size-4" />
                Remplacer l&apos;exercice
              </Button>
            ) : null}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
