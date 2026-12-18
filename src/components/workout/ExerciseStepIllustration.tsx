import type { ExerciseIllustration } from '@/lib/workout/exercise-illustrations'

import './ExerciseStepIllustration.css'

type ExerciseStepIllustrationProps = {
  illustration: ExerciseIllustration
  exerciseName: string
}

/** Étapes illustrées d'un exercice, colorisées par les tokens du thème. */
export function ExerciseStepIllustration({
  illustration,
  exerciseName,
}: ExerciseStepIllustrationProps) {
  return (
    <figure
      className={`exercise-step-illustration rounded-2xl bg-muted p-3 ring-1 ring-black/8${
        illustration.generated ? ' exercise-step-illustration--generated' : ''
      }`}
      aria-label={`Illustration ${exerciseName}`}
    >
      <ol className={illustration.wide ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-2 gap-3'}>
        {illustration.steps.map((step, index) => (
          <li key={step.label} className="space-y-2">
            <div
              role="img"
              aria-label={`${exerciseName} : ${step.label.toLowerCase()}`}
              // SVG versionné (src/assets) ou généré par le modèle articulé, jamais d'entrée utilisateur.
              dangerouslySetInnerHTML={{ __html: step.svg }}
            />
            <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <span className="grid size-5 place-items-center rounded-full bg-card text-foreground ring-1 ring-border">
                {index + 1}
              </span>
              {step.label}
            </p>
          </li>
        ))}
      </ol>
    </figure>
  )
}
