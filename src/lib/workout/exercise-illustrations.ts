import inclineDumbbellPressEnd from '@/assets/exercise-illustrations/incline-dumbbell-press-end.svg?raw'
import inclineDumbbellPressStart from '@/assets/exercise-illustrations/incline-dumbbell-press-start.svg?raw'

/**
 * Illustrations d'exercice en étapes (SVG « RCoach exercice »).
 *
 * Les SVG sont thémables : leurs couleurs passent par les variables CSS
 * `--ex-line`, `--ex-body`, `--ex-muscle`, `--ex-gear` et `--ex-gear-dark`
 * (cf. `ExerciseStepIllustration.css`).
 */
export type ExerciseIllustrationStep = {
  /** Libellé court de l'étape (« Position haute »…). */
  label: string
  /** Contenu SVG brut, injecté inline pour hériter des variables CSS. */
  svg: string
}

export type ExerciseIllustration = {
  steps: ExerciseIllustrationStep[]
}

const INCLINE_DUMBBELL_PRESS: ExerciseIllustration = {
  steps: [
    { label: 'Position haute', svg: inclineDumbbellPressStart },
    { label: 'Position basse', svg: inclineDumbbellPressEnd },
  ],
}

/** Clé : nom (anglais) de l'exercice du catalogue public, normalisé. */
const ILLUSTRATIONS_BY_CATALOG_NAME: Record<string, ExerciseIllustration> = {
  'incline chest press db (dumbbell)': INCLINE_DUMBBELL_PRESS,
}

export function normalizeIllustrationKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Illustration en étapes de l'exercice, ou null si aucune n'existe encore. */
export function getExerciseIllustration(
  exerciseName: string | null | undefined,
): ExerciseIllustration | null {
  if (!exerciseName) return null
  return ILLUSTRATIONS_BY_CATALOG_NAME[normalizeIllustrationKey(exerciseName)] ?? null
}
