import { Camera, Loader2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { FeedPostTile } from '@/components/social/feed/FeedPostTile'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { usePublishFeedPost } from '@/hooks/useFeed'
import {
  FEED_CAPTION_MAX_LENGTH,
  buildFeedPostSnapshot,
  type FeedPostFormat,
} from '@/lib/social/feed-post'
import type { RecapModel } from '@/lib/workout/recap-metrics'
import { readFileAsDataUrl } from '@/lib/workout/share-image'
import { cn } from '@/lib/utils'
import { describeActionError } from '@/lib/ui/query-error'

type FeedPublishDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  workoutId: string
  model: RecapModel
}

const FORMATS: Array<{ value: FeedPostFormat; label: string }> = [
  { value: 'gauges', label: 'Jauges' },
  { value: 'photo', label: 'Photo' },
]

/** Publication manuelle d'une séance dans le fil : rien n'est partagé sans ce geste. */
export function FeedPublishDrawer({ open, onOpenChange, workoutId, model }: FeedPublishDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const publish = usePublishFeedPost()
  const snapshot = useMemo(() => buildFeedPostSnapshot(model), [model])
  const [format, setFormat] = useState<FeedPostFormat>('gauges')
  const [caption, setCaption] = useState('')
  const [photo, setPhoto] = useState<{ file: File; previewUrl: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const missingPhoto = format === 'photo' && !photo

  async function handlePhotoSelected(file: File | undefined) {
    if (!file) {
      return
    }
    setError(null)
    try {
      setPhoto({ file, previewUrl: await readFileAsDataUrl(file) })
    } catch {
      setError('Impossible de charger la photo.')
    }
  }

  async function handlePublish() {
    setError(null)
    try {
      await publish.mutateAsync({
        workoutId,
        format,
        caption,
        snapshot,
        photo: format === 'photo' ? photo?.file : null,
      })
      onOpenChange(false)
      toast.success('Séance publiée dans votre fil', {
        description: 'Visible par vos amis.',
      })
    } catch (publishError) {
      setError(
        describeActionError(publishError, 'Impossible de publier la séance.'),
      )
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[92vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-display font-black">Publier dans mon fil</DrawerTitle>
          <DrawerDescription>Visible par vos amis uniquement.</DrawerDescription>
        </DrawerHeader>

        <div
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
          data-testid="feed-publish-drawer"
        >
          <div
            role="tablist"
            aria-label="Format de la publication"
            className="grid grid-cols-2 gap-1 rounded-full bg-surface2 p-1"
          >
            {FORMATS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={format === value}
                data-testid={`feed-format-${value}`}
                className={cn(
                  'h-10 rounded-full text-sm font-semibold transition-colors',
                  format === value ? 'bg-surface text-foreground' : 'text-text2',
                )}
                onClick={() => setFormat(value)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mx-auto w-full max-w-sm shrink-0">
            <FeedPostTile snapshot={snapshot} format={format} photoUrl={photo?.previewUrl} />
          </div>

          {format === 'photo' ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                data-testid="feed-photo-input"
                onChange={(event) => void handlePhotoSelected(event.target.files?.[0])}
              />
              <Button type="button" variant="soft" onClick={() => fileInputRef.current?.click()}>
                <Camera className="size-4" />
                {photo ? 'Changer la photo' : 'Ajouter une photo'}
              </Button>
            </>
          ) : null}

          <Input
            value={caption}
            maxLength={FEED_CAPTION_MAX_LENGTH}
            placeholder="Un mot sur la séance (optionnel)"
            aria-label="Légende de la publication"
            onChange={(event) => setCaption(event.target.value)}
          />

          {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}

          <Button
            type="button"
            variant="pill"
            disabled={publish.isPending || missingPhoto}
            data-testid="feed-publish-submit"
            onClick={() => void handlePublish()}
          >
            {publish.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Publier
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
