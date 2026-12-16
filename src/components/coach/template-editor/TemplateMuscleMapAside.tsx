import { useMemo } from 'react'

import { HumanBodyHeatmap } from '@/components/stats/BodyHeatmap'
import type { TemplateExerciseDraft } from '@/hooks/useWorkoutTemplates'
import {
  computeTemplateBodyIntensities,
  summarizeTemplateMuscles,
} from '@/lib/stats/template-muscle-summary'

/** Schéma corporel du modèle : muscles colorés selon les exercices et leurs séries. */
export function TemplateMuscleMapAside({
  exercises,
}: {
  exercises: TemplateExerciseDraft[]
}) {
  const intensities = useMemo(() => computeTemplateBodyIntensities(exercises), [exercises])
  const summary = useMemo(() => summarizeTemplateMuscles(exercises), [exercises])
  const totalSets = summary.reduce((sum, row) => sum + row.workingSets, 0)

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
            : `${exercises.length} exercice(s) · ${totalSets} série(s) de travail`}
        </p>
      </div>

      <HumanBodyHeatmap intensities={intensities} legendVariant="exercise" />

      {summary.length > 0 ? (
        <ul className="space-y-2" data-testid="template-muscle-summary">
          {summary.map((row) => (
            <li key={row.muscleGroup} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-text">{row.label}</span>
                <span className="text-xs tabular-nums text-text2">
                  {row.workingSets} série(s) · {Math.round(row.share * 100)} %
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
