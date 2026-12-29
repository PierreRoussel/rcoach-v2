import { useMemo, useRef, useState } from 'react'

import { formatDistance, formatRate, rateLabel, rateValue } from '@/components/activity/formats/distance/logic'
import { distanceProfile } from '@/components/activity/formats/distance/profile'
import { TrackStory, type TrackStoryMode, type TrackStoryModel } from '@/components/activity/formats/distance/TrackStory'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { StoryShareDrawer } from '@/components/workout/recap/StoryShareDrawer'
import { formatClock } from '@/lib/activity/format'
import { drawTrack, HIDDEN_METERS, hideEnds } from '@/lib/activity/gps/drawing'
import type { TrackSegment } from '@/lib/activity/gps/track'
import type { WorkoutActivity } from '@/lib/activity/types'
import { readFileAsDataUrl } from '@/lib/workout/share-image'

const WIDTH = 324
const HEIGHT = 300

const MODES: ReadonlyArray<{ value: TrackStoryMode; label: string }> = [
  { value: 'story', label: 'Story' },
  { value: 'photo', label: 'Ma photo' },
  { value: 'sticker', label: 'Autocollant' },
]

/** Image fabriquée sur le téléphone : aucune position ne part, ni avec elle ni dans son fichier. */
export default function TrackShareDrawer({
  open,
  onOpenChange,
  segments,
  activity,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  segments: TrackSegment[]
  activity: WorkoutActivity
}) {
  const [mode, setMode] = useState<TrackStoryMode>('story')
  const [hide, setHide] = useState(true)
  const [photo, setPhoto] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const sport = activity.sport_label ?? 'Séance'

  const model = useMemo<TrackStoryModel>(() => {
    const profile = distanceProfile(activity.sport_key)
    const rate = rateValue(activity.moving_seconds, activity.distance_m, profile)
    const visible = hide ? hideEnds(segments) : segments
    return {
      mode,
      sport,
      photo: mode === 'photo' ? photo : null,
      drawing: visible ? drawTrack(visible, WIDTH, HEIGHT) : null,
      width: WIDTH,
      height: HEIGHT,
      stats: [
        ...(activity.distance_m ? [{ label: 'Distance', value: formatDistance(activity.distance_m, profile) }] : []),
        { label: 'Durée', value: formatClock(activity.moving_seconds) },
        ...(rate !== null ? [{ label: rateLabel(profile), value: formatRate(rate, profile) }] : []),
      ],
    }
  }, [activity, hide, mode, photo, segments, sport])

  return (
    <StoryShareDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Partager mon tracé"
      description="L’image se fabrique sur ton téléphone. Ta position n’est envoyée nulle part."
      shareOptions={{ title: sport, filename: 'rcoach-trace.png', text: `${sport} avec RCoach. https://rcoach.fr` }}
      tabsLabel="Modèle d’image"
      mode={mode}
      onModeChange={setMode}
      modes={MODES}
      modeHint={mode === 'sticker' ? 'Fond transparent, à poser sur ta story.' : null}
      model={model}
      // `key` : un bloc repris d'un modèle à l'autre serait capturé avec l'ancien style.
      renderStory={(ref) => <TrackStory key={mode} ref={ref} model={model} />}
    >
      {mode === 'photo' ? (
        <>
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Photo de fond"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              setPhotoError(false)
              readFileAsDataUrl(file).then(setPhoto, () => setPhotoError(true))
            }}
          />
          <Button type="button" variant="soft" className="w-full max-w-sm" onClick={() => input.current?.click()}>
            {photo ? 'Changer de photo' : 'Choisir une photo'}
          </Button>
          {photoError ? <p role="alert" className="text-sm text-destructive">Cette photo n’a pas pu être lue.</p> : null}
        </>
      ) : null}
      <div className="flex min-h-11 w-full max-w-sm items-center justify-between gap-4 text-sm font-semibold">
        <label htmlFor="track-hide-ends">Masquer le départ et l’arrivée</label>
        <Switch id="track-hide-ends" checked={hide} onCheckedChange={setHide} />
      </div>
      <p className="w-full max-w-sm text-sm text-text2">
        {!hide
          ? 'Le départ et l’arrivée sont visibles : ils montrent souvent où tu habites.'
          : model.drawing
            ? `Les ${HIDDEN_METERS} m autour du départ et de l’arrivée sont retirés. Une forme reconnaissable peut quand même être retrouvée sur une carte.`
            : 'Ta sortie est trop courte pour cacher ces endroits : seuls les chiffres sont sur l’image.'}
      </p>
    </StoryShareDrawer>
  )
}
