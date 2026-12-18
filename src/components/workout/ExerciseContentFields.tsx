import { useId, useMemo, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { getExerciseDemoFileUrl } from '@/lib/storage/exercise-demo'
import { uploadExerciseIllustration } from '@/lib/storage/upload-exercise-illustration'
import { describeActionError } from '@/lib/ui/query-error'

type ExerciseContentFieldsProps = {
  idPrefix: string
  description: string
  onDescriptionChange: (value: string) => void
  illustrationFileId: string | null
  onIllustrationChange: (fileId: string | null) => void
  /** Signale un envoi d'image en cours (pour bloquer l'enregistrement). */
  onUploadingChange?: (uploading: boolean) => void
}

/** Description + illustration d'un exercice (création et modification). */
export function ExerciseContentFields({
  idPrefix,
  description,
  onDescriptionChange,
  illustrationFileId,
  onIllustrationChange,
  onUploadingChange,
}: ExerciseContentFieldsProps) {
  const { nhost } = useAuth()
  const inputId = useId()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const previewUrl = useMemo(
    () => getExerciseDemoFileUrl(nhost, illustrationFileId),
    [illustrationFileId, nhost],
  )

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError(null)
    setUploading(true)
    onUploadingChange?.(true)
    try {
      onIllustrationChange(await uploadExerciseIllustration(nhost, file))
    } catch (uploadError) {
      setError(
        describeActionError(uploadError, "Impossible d'envoyer l'image."),
      )
    } finally {
      setUploading(false)
      onUploadingChange?.(false)
    }
  }

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-description`}>Description</Label>
        <Textarea
          id={`${idPrefix}-description`}
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          placeholder="Placement, exécution, points de vigilance…"
          rows={3}
          className="max-h-48"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={inputId}>Illustration</Label>
        <div className="flex items-center gap-3">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Illustration de l'exercice"
              className="size-16 shrink-0 rounded-xl object-cover ring-1 ring-border"
            />
          ) : (
            <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <ImagePlus className="size-5" aria-hidden />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" className="rounded-full" asChild>
              <label htmlFor={inputId} className="cursor-pointer">
                {uploading ? 'Envoi…' : previewUrl ? "Changer l'image" : 'Ajouter une image'}
              </label>
            </Button>
            {illustrationFileId ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={() => onIllustrationChange(null)}
                disabled={uploading}
              >
                <Trash2 className="size-4" aria-hidden />
                Retirer
              </Button>
            ) : null}
          </div>
          <input
            id={inputId}
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={uploading}
            onChange={(event) => {
              void handleFile(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </div>
        {error ? <FormMessage>{error}</FormMessage> : null}
      </div>
    </>
  )
}
