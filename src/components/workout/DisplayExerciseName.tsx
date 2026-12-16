import {
  useExerciseDisplayName,
  useExerciseDisplayNameFromExercise,
  type ExerciseDisplayInput,
} from '@/hooks/useExerciseDisplayName'
import { formatExerciseInstanceLabel } from '@/lib/workout/exercise-labels'

type DisplayExerciseNameProps = {
  name: string | null | undefined
  nameFr?: string | null
  name_fr?: string | null
  exerciseId?: string | null
  id?: string | null
  /** Équipement de la ligne : suffixe « · Haltères » si `disambiguate`. */
  equipment?: string | null
  /** Vrai si ≥ 2 lignes de la vue partagent ce mouvement (`ambiguousExerciseIds`). */
  disambiguate?: boolean
  className?: string
}

export function DisplayExerciseName({
  name,
  nameFr,
  name_fr: nameFrSnake,
  exerciseId,
  id,
  equipment,
  disambiguate = false,
  className,
}: DisplayExerciseNameProps) {
  const baseName = useExerciseDisplayName({
    name: name ?? '',
    name_fr: nameFr ?? nameFrSnake,
    id: exerciseId ?? id,
  })
  const displayName = baseName
    ? formatExerciseInstanceLabel(baseName, equipment, { disambiguate })
    : baseName

  if (!displayName) {
    return null
  }

  if (className) {
    return <span className={className}>{displayName}</span>
  }

  return <>{displayName}</>
}

type DisplayExerciseProps = {
  exercise: ExerciseDisplayInput
  equipment?: string | null
  disambiguate?: boolean
  className?: string
}

export function DisplayExercise({
  exercise,
  equipment,
  disambiguate = false,
  className,
}: DisplayExerciseProps) {
  const baseName = useExerciseDisplayNameFromExercise(exercise)
  const displayName = baseName
    ? formatExerciseInstanceLabel(baseName, equipment, { disambiguate })
    : baseName

  if (!displayName) {
    return null
  }

  if (className) {
    return <span className={className}>{displayName}</span>
  }

  return <>{displayName}</>
}

export type { ExerciseDisplayInput }
