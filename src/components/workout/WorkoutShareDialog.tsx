import { Camera, Download, Link2, Loader2, Share2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'

import { StoryPreview, StoryTabs } from '@/components/workout/recap/StorySharePreview'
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
import { useStoryImage } from '@/hooks/useStoryImage'
import { useStoredWorkoutRecap } from '@/hooks/useWorkoutRecap'
import type { WorkoutDetail, WorkoutSummary } from '@/lib/graphql/operations'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import {
  downloadShareImage,
  readFileAsDataUrl,
  SHARE_OUTCOME_MESSAGES,
  shareWorkoutImage,
  type ShareImageOutcome,
} from '@/lib/workout/share-image'
import type { RecapModel } from '@/lib/workout/recap-metrics'
import { describeActionError } from '@/lib/ui/query-error'

export type ShareStoryKind = 'photo' | 'data'

const STORY_KINDS = [
  { value: 'photo', label: 'Photo' },
  { value: 'data', label: 'Data' },
] as const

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
  const [card, setCard] = useState<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const enableShare = useEnableWorkoutShare()
  const stored = useStoredWorkoutRecap(workout, open && !recapModel)
  const model = recapModel ?? stored.model
  const [kind, setKind] = useState<ShareStoryKind>('photo')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [place, setPlace] = useState('')
  const [shareToken, setShareToken] = useState(workout.share_token ?? null)
  const storyContent = useMemo(
    () => ({ kind, model, photoUrl, place }),
    [kind, model, photoUrl, place],
  )
  const image = useStoryImage(card, storyContent)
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

  async function handlePhotoSelected(file: File | undefined) {
    if (!file) {
      return
    }
    setError(null)
    try {
      setPhotoUrl(await readFileAsDataUrl(file))
    } catch (photoError) {
      setError(
        describeActionError(photoError, 'Impossible de charger la photo.'),
      )
    }
  }

  async function sendImage(
    send: (blob: Blob) => Promise<ShareImageOutcome>,
    errorMessage: string,
  ) {
    if (!image.blob) {
      return
    }
    setError(null)
    setMessage(null)
    setIsBusy(true)

    try {
      setMessage(SHARE_OUTCOME_MESSAGES[await send(image.blob)])
    } catch (sendError) {
      setError(describeActionError(sendError, errorMessage))
    } finally {
      setIsBusy(false)
    }
  }

  // L'image ne contient aucun lien : pas de jeton public créé ici (seul « Copier le lien » en crée un).
  function handleShareImage() {
    return sendImage(
      (blob) =>
        shareWorkoutImage(blob, {
          title: workout.title,
          text: `Ma séance « ${workout.title} » sur RCoach`,
        }),
      "Impossible de partager l'image.",
    )
  }

  function handleDownloadImage() {
    return sendImage(
      (blob) => downloadShareImage(blob, { title: workout.title }),
      "Impossible d'enregistrer l'image.",
    )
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
        describeActionError(linkError, 'Impossible de copier le lien.'),
      )
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {/* 92vh : la base du tiroir (80vh, sélecteur data-*) l'emportait sur `max-h-[92vh]`. */}
      <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[92vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-display font-black">Partager la séance</DrawerTitle>
          <DrawerDescription>
            Publiez une carte visuelle sur Instagram ou Facebook, ou copiez le lien.
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-4 pb-4">
          {/* Un cours sans série notée n'a ni tonnage ni records à montrer. */}
          {model.setsCount > 0 ? (
            <StoryTabs
              label="Type de story"
              value={kind}
              options={STORY_KINDS}
              onChange={setKind}
            />
          ) : null}

          <StoryPreview>
            {kind === 'photo' ? (
              <WorkoutStoryPhoto ref={setCard} model={model} photoUrl={photoUrl} place={place} />
            ) : (
              <WorkoutStoryData ref={setCard} model={model} />
            )}
          </StoryPreview>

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

          {message ? <FeedbackMessage variant="success">{message}</FeedbackMessage> : null}
          {error || image.error ? (
            <FeedbackMessage variant="error">
              {error ?? 'Impossible de préparer l’image. Fermez puis rouvrez cette fenêtre.'}
            </FeedbackMessage>
          ) : null}
        </div>

        {/* Actions toujours visibles sous l'aperçu. Mobile : principale pleine largeur,
            secondaires côte à côte ; ≥ sm : une rangée assez large pour « Partager l'image ». */}
        <div className="mx-auto grid w-full max-w-sm shrink-0 grid-cols-2 gap-2 px-4 pt-2 pb-6 sm:max-w-2xl sm:grid-cols-3">
          <Button
            type="button"
            variant="pill"
            className="col-span-2 sm:col-span-1"
            disabled={isBusy || !image.blob}
            onClick={() => void handleShareImage()}
          >
            {isBusy || image.isPreparing ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Share2 className="size-4" />
            )}
            Partager l&apos;image
          </Button>
          <Button
            type="button"
            variant="soft"
            className="sm:h-14"
            disabled={isBusy || !image.blob}
            onClick={() => void handleDownloadImage()}
          >
            <Download className="size-4" />
            Enregistrer
          </Button>
          <Button
            type="button"
            variant="outline"
            className="sm:h-14"
            disabled={isBusy}
            onClick={() => void handleCopyLink()}
          >
            <Link2 className="size-4" />
            Copier le lien
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
