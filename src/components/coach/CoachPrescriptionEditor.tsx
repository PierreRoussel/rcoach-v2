import { useBlocker } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { ExerciseSetsEditor } from '@/components/workout/ExerciseSetsEditor'
import { Pill } from '@/design-system'
import {
  useReplaceCoachPrescriptionSets,
  useUpdateCoachPrescriptionExercise,
} from '@/hooks/useCoachPrescription'
import { useAthleteLastLoads } from '@/hooks/useAthleteLastLoads'
import { useExerciseContent } from '@/hooks/useExerciseContent'
import {
  MAX_COACH_COMMENT_LENGTH,
  type CoachIllustrationSource,
  type CoachPrescription,
} from '@/lib/coach/prescription-types'
import { uploadCoachIllustration } from '@/lib/storage/upload-coach-illustration'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { prescriptionToPlannedLine } from '@/lib/coach/prescription-sets'
import { samePlannedSets, type PlannedSet } from '@/lib/schedule/planned-loads'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { describeActionError } from '@/lib/ui/query-error'
import { ambiguousExerciseIds } from '@/lib/workout/exercise-labels'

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
        <Label className="relative inline-flex cursor-pointer items-center">
          {/* Champ natif : la largeur du composant Input annule `sr-only` et fait déborder la page. */}
          <input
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
  const replaceSets = useReplaceCoachPrescriptionSets()
  /** Séries modifiées et pas encore enregistrées, par ligne d'exercice. */
  const [drafts, setDrafts] = useState<Record<string, PlannedSet[]>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const lines = useMemo(
    () =>
      [...prescription.coach_prescription_exercises].sort(
        (a, b) => a.sort_order - b.sort_order,
      ),
    [prescription.coach_prescription_exercises],
  )
  const ambiguousIds = useMemo(() => ambiguousExerciseIds(lines), [lines])
  const savedLines = useMemo(() => lines.map(prescriptionToPlannedLine), [lines])
  const plannedLines = savedLines.map((line, index) => ({
    ...line,
    sets: drafts[lines[index]!.id ?? ''] ?? line.sets,
  }))
  const lastLoadsFor = useAthleteLastLoads(prescription.athlete_id, savedLines)
  const dirtyIds = lines.flatMap((line, index) =>
    line.id && !samePlannedSets(plannedLines[index]!.sets, savedLines[index]!.sets) ? [line.id] : [],
  )

  async function saveSets() {
    setSaving(true)
    setSaveError(null)
    try {
      for (const id of dirtyIds) {
        await replaceSets.mutateAsync({ exerciseLineId: id, sets: drafts[id]! })
      }
      // Une série modifiée pendant l'envoi reste à enregistrer.
      setDrafts((current) =>
        Object.fromEntries(Object.entries(current).filter(([id, sets]) => sets !== drafts[id])),
      )
      toast.success('Séries enregistrées')
    } catch (error) {
      setSaveError(describeActionError(error, 'Les séries n’ont pas pu être enregistrées.'))
    } finally {
      setSaving(false)
    }
  }

  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (dirtyIds.length === 0 || current.pathname === next.pathname) return false
      const leave = await requestConfirm({
        title: 'Quitter sans enregistrer ?',
        description: 'Les séries modifiées de cette prescription seront perdues.',
        confirmLabel: 'Quitter',
        cancelLabel: 'Rester',
        destructive: true,
      })
      return !leave
    },
    enableBeforeUnload: () => dirtyIds.length > 0,
  })

  return (
    <div className="space-y-4">
      {lines.map((line, index) => (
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
            {line.id ? (
              <div className="max-w-2xl space-y-2">
                <h3 className="text-sm font-semibold">Séries, répétitions et charges</h3>
                <ExerciseSetsEditor
                  line={plannedLines[index]!}
                  position={index}
                  withTargetRpe
                  lastLoads={lastLoadsFor(plannedLines[index]!)}
                  onChange={(sets) => setDrafts((current) => ({ ...current, [line.id!]: sets }))}
                />
              </div>
            ) : null}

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
          </CardContent>
        </Card>
      ))}

      {dirtyIds.length > 0 ? (
        <div className="sticky bottom-[calc(4.5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] z-30 -mx-4 space-y-2 bg-background px-4 py-3 md:bottom-0 md:mx-0 md:px-0">
          {saveError ? <FeedbackMessage variant="error">{saveError}</FeedbackMessage> : null}
          <Button type="button" variant="pill" className="md:w-auto" disabled={saving} onClick={() => void saveSets()}>
            {saving ? 'Enregistrement…' : 'Enregistrer les séries'}
          </Button>
        </div>
      ) : null}
    </div>
  )
}