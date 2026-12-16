import { Button } from '@/components/ui/button'
import type { Exercise } from '@/lib/graphql/operations'
import { findExistingMovement } from '@/lib/workout/exercise-canonical-name'
import { formatExerciseInstanceLabel } from '@/lib/workout/exercise-labels'
import { resolveExerciseDisplayName } from '@/lib/workout/translate-exercise-name'

type ExistingMovementHintProps = {
  name: string
  catalog: Exercise[]
  onUse: (exercise: Exercise, equipment: string | null) => void
}

/** Création perso : propose le mouvement existant plutôt qu'un doublon « Dumbbell Squat ». */
export function ExistingMovementHint({ name, catalog, onUse }: ExistingMovementHintProps) {
  const match = name.trim().length >= 3 ? findExistingMovement(name, catalog) : null
  if (!match) {
    return null
  }
  const label = formatExerciseInstanceLabel(
    resolveExerciseDisplayName(match.exercise, 'fr'),
    match.equipment,
    { disambiguate: Boolean(match.equipment) },
  )
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 px-3 py-2 text-sm"
      data-testid="existing-movement-hint"
    >
      <span className="text-text2">« {label} » existe déjà.</span>
      <Button
        type="button"
        size="sm"
        variant="soft"
        onClick={() => onUse(match.exercise, match.equipment)}
      >
        Utiliser
      </Button>
    </div>
  )
}
