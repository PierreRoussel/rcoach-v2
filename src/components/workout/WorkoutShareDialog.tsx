import { Camera, Download, Link2, Loader2, Share2 } from 'lucide-react'
import { useRef, useState } from 'react'

import {
  WorkoutStoryData,
  WorkoutStoryPhoto,
} from '@/components/workout/recap/WorkoutStories'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import {
  copyWorkoutShareLink,
  ensureWorkoutShareToken,
  useEnableWorkoutShare,
} from '@/hooks/useWorkoutSharing'
import { useStoredWorkoutRecap } from '@/hooks/useWorkoutRecap'
import type { WorkoutDetail, WorkoutSummary } from '@/lib/graphql/operations'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import {
  downloadShareImage,
  exportShareCardElement,
  readFileAsDataUrl,
  shareWorkoutImage,
  STORY_EXPORT_PIXEL_RATIO,
} from '@/lib/workout/share-image'
import type { RecapModel } from '@/lib/workout/recap-metrics'
import { cn } from '@/lib/utils'

export type ShareStoryKind = 'photo' | 'data'

type WorkoutShareDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  workout: (WorkoutDetail | WorkoutSummary) & { share_token?: string | null }
  /** Modèle déjà calculé (fin de séance) : évite de relire l'historique. */
  recapModel?: RecapModel | null
}

export function WorkoutShareDialog({
  open,
  onOpenChange,
  workout,
  recapModel,
}: WorkoutShareDialogProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const enableShare = useEnableWorkoutShare()
  const stored = useStoredWorkoutRecap(workout, open && !recapModel)
  const model = recapModel ?? stored.model
  const [kind, setKind] = useState<ShareStoryKind>('photo')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [place, setPlace] = useState('')
  const [shareToken, setShareToken] = useState(workout.share_token ?? null)
  const [isBusy, setIsBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function resolveShareToken() {
    return ensureWorkoutShareToken(
      { ...workout, share_token: shareToken ?? workout.share_token },
      async (input) => {
        const result = await enableShare.mutateAsync(input)
        setShareToken(result.share_token)
        return result
      },
    )
  }

  async function exportCard() {
    if (!cardRef.current) {
      throw new Error("L'aperçu n'est pas prêt.")
    }

    return exportShareCardElement(cardRef.current, {
      pixelRatio: STORY_EXPORT_PIXEL_RATIO,
    })
  }

  async function handlePhotoSelected(file: File | undefined) {
    if (!file) {
      return
    }
    setError(null)
    try {
      setPhotoUrl(await readFileAsDataUrl(file))
    } catch (photoError) {
      setError(
        photoError instanceof Error ? photoError.message : 'Impossible de charger la photo.',
      )
    }
  }

  async function handleShareImage() {
    setError(null)
    setMessage(null)
    setIsBusy(true)

    try {
      await resolveShareToken()
      const blob = await exportCard()
      await shareWorkoutImage(blob, {
        title: workout.title,
        text: `Ma séance « ${workout.title} » sur RCoach`,
      })
      setMessage('Image partagée.')
    } catch (shareError) {
      if (isGraphqlMissingFieldError(shareError, 'share_token')) {
        setError(
          'Le partage nécessite un redéploiement Nhost (migration workout_sharing).',
        )
        return
      }

      setError(
        shareError instanceof Error
          ? shareError.message
          : "Impossible de partager l'image.",
      )
    } finally {
      setIsBusy(false)
    }
  }

  async function handleDownloadImage() {
    setError(null)
    setMessage(null)
    setIsBusy(true)

    try {
      const blob = await exportCard()
      await downloadShareImage(blob)
      setMessage('Image enregistrée.')
    } catch (downloadError) {
      setError(
        downloadError instanceof Error
          ? downloadError.message
          : "Impossible d'enregistrer l'image.",
      )
    } finally {
      setIsBusy(false)
    }
  }

  async function handleCopyLink() {
    setError(null)
    setMessage(null)
    setIsBusy(true)

    try {
      const token = await resolveShareToken()
      const url = await copyWorkoutShareLink(token)
      setMessage(`Lien copié : ${url}`)
    } catch (linkError) {
      if (isGraphqlMissingFieldError(linkError, 'share_token')) {
        setError(
          'Le partage nécessite un redéploiement Nhost (migration workout_sharing).',
        )
        return
      }

      setError(
        linkError instanceof Error ? linkError.message : 'Impossible de copier le lien.',
      )
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-display font-black">Partager la séance</DrawerTitle>
          <DrawerDescription>
            Publiez une carte visuelle sur Instagram ou Facebook, ou copiez le lien.
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex flex-col items-center gap-4 overflow-y-auto px-4 pb-6">
          <div
            role="tablist"
            aria-label="Type de story"
            className="grid w-full max-w-sm grid-cols-2 gap-1 rounded-full bg-surface2 p-1"
          >
            {(['photo', 'data'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={kind === value}
                data-testid={`share-story-${value}`}
                className={cn(
                  'h-10 rounded-full text-sm font-semibold transition-colors',
                  kind === value ? 'bg-surface text-foreground' : 'text-text2',
                )}
                onClick={() => setKind(value)}
              >
                {value === 'photo' ? 'Photo' : 'Data'}
              </button>
            ))}
          </div>

          <div className="h-[512px] w-[288px] overflow-hidden rounded-2xl">
            <div className="origin-top-left scale-[0.8]">
              {kind === 'photo' ? (
                <WorkoutStoryPhoto ref={cardRef} model={model} photoUrl={photoUrl} place={place} />
              ) : (
                <WorkoutStoryData ref={cardRef} model={model} />
              )}
            </div>
          </div>

          {kind === 'photo' ? (
            <div className="grid w-full max-w-sm grid-cols-1 gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                data-testid="share-photo-input"
                onChange={(event) => void handlePhotoSelected(event.target.files?.[0])}
              />
              <Button
                type="button"
                variant="soft"
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="size-4" />
                {photoUrl ? 'Changer la photo' : 'Ajouter une photo'}
              </Button>
              <Input
                value={place}
                maxLength={40}
                placeholder="Lieu (optionnel)"
                aria-label="Lieu de la séance"
                onChange={(event) => setPlace(event.target.value)}
              />
            </div>
          ) : null}

          <div className="grid w-full max-w-sm grid-cols-1 gap-2 sm:grid-cols-3">
            <Button
              type="button"
              variant="pill"
              disabled={isBusy}
              onClick={() => void handleShareImage()}
            >
              {isBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Share2 className="size-4" />
              )}
              Partager l&apos;image
            </Button>
            <Button
              type="button"
              variant="soft"
              disabled={isBusy}
              onClick={() => void handleDownloadImage()}
            >
              <Download className="size-4" />
              Enregistrer
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => void handleCopyLink()}
            >
              <Link2 className="size-4" />
              Copier le lien
            </Button>
          </div>

          {message ? <FeedbackMessage variant="success">{message}</FeedbackMessage> : null}
          {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
