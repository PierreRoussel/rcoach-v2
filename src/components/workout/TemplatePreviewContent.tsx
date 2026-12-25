import { DisplayExercise } from '@/components/workout/DisplayExerciseName'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { WorkoutTemplate } from '@/lib/graphql/operations'
import { formatLineSetSummary } from '@/lib/stats/exercise-metric'
import { isEmomSessionMode } from '@/lib/workout/template-session-label'
import { countLabel } from '@/lib/i18n/plural'

type TemplatePreviewContentProps = {
  template: WorkoutTemplate
}

export function TemplatePreviewContent({ template }: TemplatePreviewContentProps) {
  const isEmom = isEmomSessionMode(template.session_mode)

  return (
    <div className="space-y-3">
      {template.workout_template_exercises.map((entry) => (
        <Card key={entry.id}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {entry.exercise ? (
                <DisplayExercise exercise={entry.exercise} />
              ) : (
                'Exercice'
              )}
            </CardTitle>
            <CardDescription>
              {isEmom
                ? formatLineSetSummary(
                    {
                      reps: entry.target_reps ?? null,
                      weight_kg: entry.target_weight_kg ?? null,
                    },
                    entry,
                    { includeRpe: false },
                  ) ?? 'EMOM · objectif libre'
                : countLabel(entry.workout_template_sets.length, 'série')}
            </CardDescription>
          </CardHeader>
          {!isEmom ? (
            <CardContent className="space-y-1.5">
              {entry.workout_template_sets.map((set) => (
                <p key={set.set_index} className="text-sm text-muted-foreground">
                  Série {set.set_index + 1} ·{' '}
                  {formatLineSetSummary(set, entry)}
                </p>
              ))}
            </CardContent>
          ) : null}
        </Card>
      ))}
    </div>
  )
}
