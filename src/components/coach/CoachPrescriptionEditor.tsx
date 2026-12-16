import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { Pill } from '@/design-system'
import {
  useUpdateCoachPrescriptionExercise,
  useUpdateCoachPrescriptionSetTargetRpe,
} from '@/hooks/useCoachPrescription'
import { useExerciseContent } from '@/hooks/useExerciseContent'
import {
  MAX_COACH_COMMENT_LENGTH,
  type CoachIllustrationSource,
  type CoachPrescription,
} from '@/lib/coach/prescription-types'
import { uploadCoachIllustration } from '@/lib/storage/upload-coach-illustration'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isRpeValue } from '@/lib/workout/rpe-values'
import { ambiguousExerciseIds } from '@/lib/workout/exercise-labels'
import { Input } from '@/components/ui/input'

type CoachPrescriptionEditorProps = {
  prescription: CoachPrescription
}

function IllustrationSelector({
  exerciseId,
  value,
  source,
  onChange,
}: {
  exerciseId: string
  value: string | null
  source: CoachIllustrationSource | null
  onChange: (next: {
    fileId: string | null
    source: CoachIllustrationSource | null
  }) => void
}) {
  const { nhost } = useAuth()
  const { data: content } = useExerciseContent(exerciseId)
  const [uploading, setUploading] = useState(false)

  async function handleUpload(file: File | undefined) {
    if (!file) return
    setUploading(true)
    try {
      const fileId = await uploadCoachIllustration(nhost, file)
      onChange({ fileId, source: 'coach_upload' })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-2">
      <Label>Illustration</Label>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={source === 'catalog_demo' ? 'pill' : 'soft'}
          onClick={() =>
            onChange({
              fileId: content?.demo_file_id ?? null,
              source: content?.demo_file_id ? 'catalog_demo' : null,
            })
          }
        >
          Démo catalogue
        </Button>
        <Button
          type="button"
          size="sm"
          variant={source === 'catalog_poster' ? 'pill' : 'soft'}
          onClick={() =>
            onChange({
              fileId: content?.demo_poster_file_id ?? null,
              source: content?.demo_poster_file_id ? 'catalog_poster' : null,
            })
          }
        >
          Poster catalogue
        </Button>
        <Label className="inline-flex cursor-pointer items-center">
          <Input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={uploading}
            onChange={(event) => void handleUpload(event.target.files?.[0])}
          />
          <Button type="button" size="sm" variant="soft" asChild>
            <span>{uploading ? 'Envoi…' : 'Upload coach'}</span>
          </Button>
        </Label>
      </div>
      {value ? <Pill tone="accent">Illustration définie</Pill> : null}
    </div>
  )
}

export function CoachPrescriptionEditor({
  prescription,
}: CoachPrescriptionEditorProps) {
  const updateExercise = useUpdateCoachPrescriptionExercise()
  const updateSetRpe = useUpdateCoachPrescriptionSetTargetRpe()

  const lines = useMemo(
    () =>
      [...prescription.coach_prescription_exercises].sort(
        (a, b) => a.sort_order - b.sort_order,
      ),
    [prescription.coach_prescription_exercises],
  )
  const ambiguousIds = useMemo(() => ambiguousExerciseIds(lines), [lines])

  return (
    <div className="space-y-4">
      {lines.map((line) => (
        <Card key={line.id ?? `${line.exercise_id}-${line.sort_order}`} className="rounded-[20px]">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">
              <DisplayExerciseName
                name={line.exercise?.name ?? 'Exercice'}
                nameFr={line.exercise?.name_fr}
                exerciseId={line.exercise_id}
                equipment={line.equipment ?? line.exercise?.equipment}
                disambiguate={ambiguousIds.has(line.exercise_id)}
              />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`comment-${line.id}`}>Commentaire coach</Label>
              <Textarea
                id={`comment-${line.id}`}
                maxLength={MAX_COACH_COMMENT_LENGTH}
                defaultValue={line.coach_comment ?? ''}
                rows={4}
                placeholder="Technique, amplitude, tempo…"
                onBlur={(event) => {
                  if (!line.id) return
                  const next = event.target.value.trim()
                  if (next === (line.coach_comment?.trim() ?? '')) return
                  void updateExercise.mutateAsync({
                    id: line.id,
                    coachComment: next || null,
                    illustrationFileId: line.illustration_file_id ?? null,
                    illustrationSource: line.illustration_source ?? null,
                  })
                }}
              />
            </div>

            {line.id ? (
              <IllustrationSelector
                exerciseId={line.exercise_id}
                value={line.illustration_file_id ?? null}
                source={line.illustration_source ?? null}
                onChange={(next) => {
                  void updateExercise.mutateAsync({
                    id: line.id!,
                    coachComment: line.coach_comment ?? null,
                    illustrationFileId: next.fileId,
                    illustrationSource: next.source,
                  })
                }}
              />
            ) : null}

            <div className="space-y-2">
              <Label>RPE cible par série</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {(line.coach_prescription_sets ?? []).map((set) => (
                  <div key={set.id ?? set.set_index} className="flex items-center gap-2">
                    <span className="w-10 text-sm text-text2">S{set.set_index + 1}</span>
                    <Input
                      type="number"
                      step="0.5"
                      min={6}
                      max={10}
                      defaultValue={set.target_rpe ?? ''}
                      placeholder="—"
                      className="h-10"
                      onBlur={(event) => {
                        if (!set.id) return
                        const raw = event.target.value.trim()
                        const parsed = raw === '' ? null : Number(raw)
                        if (parsed != null && !isRpeValue(parsed)) {
                          return
                        }
                        void updateSetRpe.mutateAsync({
                          id: set.id,
                          targetRpe: parsed,
                        })
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}