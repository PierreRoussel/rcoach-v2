import inclineDumbbellPressEnd from '@/assets/exercise-illustrations/incline-dumbbell-press-end.svg?raw'
import inclineDumbbellPressStart from '@/assets/exercise-illustrations/incline-dumbbell-press-start.svg?raw'

import { resolveCatalogMovement } from './exercise-figure/catalog'
import { MOVEMENTS, renderMovement } from './exercise-figure/movements'

/**
 * Illustrations d'exercice en étapes (SVG « RCoach exercice »).
 *
 * Les SVG sont thémables : leurs couleurs passent par les variables CSS
 * `--ex-line`, `--ex-body`, `--ex-muscle`, `--ex-gear` et `--ex-gear-dark`
 * (cf. `ExerciseStepIllustration.css`).
 *
 * Deux sources : des SVG dessinés (`src/assets`) et le modèle articulé
 * (`exercise-figure/`), qui génère les étapes à partir d'une pose, de profil
 * ou de face selon le mouvement.
 */
export type ExerciseIllustrationStep = {
  /** Libellé court de l'étape (« Position haute »…). */
  label: string
  /** Contenu SVG brut, injecté inline pour hériter des variables CSS. */
  svg: string
}

export type ExerciseIllustration = {
  steps: ExerciseIllustrationStep[]
  /** Figure large (allongée, pompes…) : étapes empilées plutôt que côte à côte. */
  wide?: boolean
  /** Issue du modèle articulé : hauteur bornée (silhouettes debout très étroites). */
  generated?: boolean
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
  // Nom après la migration qui retire le matériel des noms du catalogue.
  'incline chest press': INCLINE_DUMBBELL_PRESS,
}

export function normalizeIllustrationKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Vrai si le cadre du SVG est plus large que haut. */
function isWideSvg(svg: string | undefined): boolean {
  const box = svg ? /viewBox="([^"]+)"/.exec(svg)?.[1].split(' ').map(Number) : undefined
  return box ? box[2] / box[3] > 1 : false
}

/** Les figures sont générées à la demande, une seule fois par mouvement et par charge. */
const renderedFigures = new Map<string, ExerciseIllustration>()

function getFigureIllustration(
  exerciseName: string,
  equipment?: string | null,
): ExerciseIllustration | null {
  const match = resolveCatalogMovement(exerciseName, equipment)
  if (!match) return null
  const muscles = match.muscles ?? null
  const id = [match.id, match.gear, ...(muscles ?? [])].join('-')
  let illustration = renderedFigures.get(id)
  if (!illustration) {
    const movement = MOVEMENTS[match.id](match.gear)
    const steps = renderMovement(
      id,
      muscles && !('view' in movement) ? { ...movement, muscles } : movement,
    )
    illustration = { steps, wide: isWideSvg(steps[0].svg), generated: true }
    renderedFigures.set(id, illustration)
  }
  return illustration
}

/**
 * Illustration en étapes de l'exercice, ou null si aucune n'existe encore.
 * `equipment` (fiche du catalogue) précise la charge quand le nom ne la dit pas.
 */
export function getExerciseIllustration(
  exerciseName: string | null | undefined,
  equipment?: string | null,
): ExerciseIllustration | null {
  if (!exerciseName) return null
  return (
    ILLUSTRATIONS_BY_CATALOG_NAME[normalizeIllustrationKey(exerciseName)] ??
    getFigureIllustration(exerciseName, equipment)
  )
}
