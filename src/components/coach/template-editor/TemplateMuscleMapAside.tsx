import { useMemo } from 'react'

import { HumanBodyHeatmap } from '@/components/stats/BodyHeatmap'
import type { TemplateExerciseDraft } from '@/hooks/useWorkoutTemplates'
import {
  computeTemplateBodyIntensities,
  summarizeTemplateMuscles,
} from '@/lib/stats/template-muscle-summary'
import { MUSCLE_ROLE_WEIGHTS } from '@/lib/stats/muscle-weights'
import { countLabel } from '@/lib/i18n/plural'

/** Schéma corporel du modèle : muscles colorés selon les exercices et leurs séries. */
export function TemplateMuscleMapAside({
  exercises,
}: {
  exercises: TemplateExerciseDraft[]
}) {
  const intensities = useMemo(() => computeTemplateBodyIntensities(exercises), [exercises])
  const summary = useMemo(() => summarizeTemplateMuscles(exercises), [exercises])
  // Séries réelles (non pondérées) : chaque série n'est comptée qu'une fois ici.
  const totalSets = exercises.reduce(
    (sum, exercise) =>
      sum + Math.max(1, exercise.sets.filter((set) => set.setType !== 'warmup').length),
    0,
  )

  return (
    <aside
      aria-label="Muscles sollicités"
      data-testid="template-muscle-map"
      className="space-y-4 rounded-[20px] border border-line bg-surface p-5"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Muscles sollicités
        </p>
        <p className="mt-1 text-sm text-text2">
          {exercises.length === 0
            ? 'Ajoutez des exercices pour voir les zones travaillées.'
            : `${countLabel(exercises.length, 'exercice')} · ${countLabel(totalSets, 'série')} de travail`}
        </p>
        {exercises.length > 0 ? (
          <p className="mt-1 text-xs text-text3">
            Pondération : muscle principal ×{MUSCLE_ROLE_WEIGHTS.primary}, secondaire ×
            {MUSCLE_ROLE_WEIGHTS.secondary}.
          </p>
        ) : null}
      </div>

      <HumanBodyHeatmap intensities={intensities} legendVariant="exercise" />

      {summary.length > 0 ? (
        <ul className="space-y-2" data-testid="template-muscle-summary">
          {summary.map((row) => (
            <li key={row.muscleGroup} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-text">{row.label}</span>
                <span className="text-xs tabular-nums text-text2">
                  {countLabel(row.workingSets, 'série')} · {Math.round(row.share * 100)} %
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface2">
                <div
                  className="h-full rounded-full bg-brand-accent"
                  style={{ width: `${Math.max(row.share * 100, 4)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </aside>
  )
}
