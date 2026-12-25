import { Download, Loader2, Share2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { StrengthStory } from '@/components/strength/StrengthStory'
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
import type { StrengthLevels } from '@/lib/strength/strength-level'
import {
  buildStrengthStory,
  canShareRanking,
  type StrengthStoryMode,
} from '@/lib/strength/strength-story'
import { describeActionError } from '@/lib/ui/query-error'
import {
  downloadShareImage,
  SHARE_OUTCOME_MESSAGES,
  shareWorkoutImage,
  type ShareImageOutcome,
} from '@/lib/workout/share-image'

const SHARE_OPTIONS = {
  title: 'Mon niveau de force',
  filename: 'rcoach-niveau-force.png',
  // Aucun chiffre ici : le texte ne doit rien révéler de plus que l'image.
  text: 'Mon niveau de force sur RCoach. Et toi ? https://rcoach.fr',
}

type StrengthShareDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  levels: StrengthLevels
}

export function StrengthShareDialog({ open, onOpenChange, levels }: StrengthShareDialogProps) {
  const [mode, setMode] = useState<StrengthStoryMode>('loads')
  const [card, setCard] = useState<HTMLDivElement | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const rankingAvailable = canShareRanking(levels)
  const model = useMemo(() => buildStrengthStory(levels, mode, new Date()), [levels, mode])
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
          <DrawerTitle className="font-bold">Partager mon niveau</DrawerTitle>
          <DrawerDescription>
            Ni votre poids, ni votre sexe, ni votre âge n’apparaissent sur l’image.
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-4 pb-4">
          <StoryTabs
            label="Contenu de l’image"
            value={mode}
            options={[
              { value: 'loads', label: 'Charges' },
              { value: 'ranking', label: 'Classement', disabled: !rankingAvailable },
            ]}
            onChange={(next) => {
              setMode(next)
              setMessage(null)
              setError(null)
            }}
          />
          {rankingAvailable ? null : (
            <p className="text-center text-xs text-text2">
              Le classement s’affiche dès que vous dépassez 25&nbsp;% des compétiteurs de votre
              gabarit.
            </p>
          )}
          <StoryPreview>
            <StrengthStory ref={setCard} model={model} />
          </StoryPreview>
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
            onClick={() => void run((blob) => shareWorkoutImage(blob, SHARE_OPTIONS))}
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
            onClick={() => void run((blob) => downloadShareImage(blob, SHARE_OPTIONS))}
          >
            <Download className="size-4" />
            Enregistrer
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
