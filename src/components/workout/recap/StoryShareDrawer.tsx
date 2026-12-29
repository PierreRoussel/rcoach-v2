import { Download, Loader2, Share2 } from 'lucide-react'
import { useState, type ReactNode, type Ref } from 'react'

import { StoryPreview, StoryTabs } from '@/components/workout/recap/StorySharePreview'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { useStoryImage } from '@/hooks/useStoryImage'
import { describeActionError } from '@/lib/ui/query-error'
import {
  downloadShareImage,
  SHARE_OUTCOME_MESSAGES,
  shareWorkoutImage,
  type ShareImageOutcome,
} from '@/lib/workout/share-image'

type StoryShareDrawerProps<Mode extends string> = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  /** Fichier et texte envoyés avec l'image. Aucune donnée personnelle chiffrée dans le texte. */
  shareOptions: { title: string; filename: string; text: string }
  tabsLabel?: string
  mode: Mode
  onModeChange: (mode: Mode) => void
  modes: ReadonlyArray<{ value: Mode; label: string; disabled?: boolean }>
  /** Pourquoi un onglet est désactivé. */
  modeHint?: ReactNode
  /** Contenu de la story, mémoïsé : tout nouvel objet régénère l'image. */
  model: unknown
  renderStory: (ref: Ref<HTMLDivElement>) => ReactNode
  /** Réglages propres à la story, sous l'aperçu. */
  children?: ReactNode
}

/** Partage d'une story à plusieurs variantes (niveau de force, semaine, invitation à un cours). */
export function StoryShareDrawer<Mode extends string>({
  open,
  onOpenChange,
  title,
  description,
  shareOptions,
  tabsLabel = 'Contenu de l’image',
  mode,
  onModeChange,
  modes,
  modeHint,
  model,
  renderStory,
  children,
}: StoryShareDrawerProps<Mode>) {
  const [card, setCard] = useState<HTMLDivElement | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const image = useStoryImage(card, model)

  async function run(send: (blob: Blob) => Promise<ShareImageOutcome>) {
    if (!image.blob) {
      return
    }
    setError(null)
    setMessage(null)
    setIsBusy(true)
    try {
      setMessage(SHARE_OUTCOME_MESSAGES[await send(image.blob)])
    } catch (shareError) {
      setError(describeActionError(shareError, "Impossible de partager l'image."))
    } finally {
      setIsBusy(false)
    }
  }

  const disabled = isBusy || !image.blob

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[92vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-bold">{title}</DrawerTitle>
          <DrawerDescription>{description}</DrawerDescription>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-4 pb-4">
          <StoryTabs
            label={tabsLabel}
            value={mode}
            options={modes}
            onChange={(next) => {
              onModeChange(next)
              setMessage(null)
              setError(null)
            }}
          />
          {modeHint ? <p className="text-center text-xs text-text2">{modeHint}</p> : null}
          <StoryPreview>{renderStory(setCard)}</StoryPreview>
          {children}
          {message ? <FeedbackMessage variant="success">{message}</FeedbackMessage> : null}
          {error || image.error ? (
            <FeedbackMessage variant="error">
              {error ?? 'Impossible de préparer l’image. Fermez puis rouvrez cette fenêtre.'}
            </FeedbackMessage>
          ) : null}
        </div>

        <div className="mx-auto grid w-full max-w-sm shrink-0 grid-cols-1 gap-2 px-4 pt-2 pb-6 sm:max-w-2xl sm:grid-cols-2">
          <Button
            type="button"
            variant="pill"
            disabled={disabled}
            onClick={() => void run((blob) => shareWorkoutImage(blob, shareOptions))}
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
            disabled={disabled}
            onClick={() => void run((blob) => downloadShareImage(blob, shareOptions))}
          >
            <Download className="size-4" />
            Enregistrer
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
