import { AlertCircle, Eye, Link2, Mic, Play, SwitchCamera, Video, VideoOff, Wifi } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { CARD, Notice, SwitchRow } from '@/components/group-class/class-ui'
import { ClassSelect, Field } from '@/components/group-class/coach/fields'
import { FoldedPeople, PersonRow } from '@/components/group-class/coach/people'
import { EntryRequests } from '@/components/group-class/live/EntryRequests'
import { FallbackSheet } from '@/components/group-class/live/FallbackSheet'
import { CoachLiveShell } from '@/components/group-class/live/CoachLiveShell'
import { LiveVideo, OVERLAY } from '@/components/group-class/live/live-ui'
import { mediaProblemText } from '@/components/group-class/live/media-problem'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import type { LocalMedia } from '@/hooks/useLocalMedia'
import { useNow } from '@/hooks/useNow'
import { describeCoachError } from '@/lib/group-class/errors'
import { capitalize, formatTime } from '@/lib/group-class/format'
import { plural } from '@/lib/group-class/labels'
import { listDevices, watchLevel } from '@/lib/group-class/live/media'
import { cn } from '@/lib/utils'

const OPENS_MS = 30 * 60_000
const LEVELS = 22

/** Avant le cours : cadrage, son, arrivées. Personne ne voit encore le coach. */
export function CoachPrepare({
  room,
  state,
  media,
  onStart,
  starting,
}: {
  room: LiveRoom
  state: LiveSnapshot
  media: LocalMedia
  onStart: () => void
  starting: boolean
}) {
  const now = useNow(5_000) + state.offset
  const [devices, setDevices] = useState<{ cameras: MediaDeviceInfo[]; mics: MediaDeviceInfo[] }>({
    cameras: [],
    mics: [],
  })
  const [fallback, setFallback] = useState(false)
  const { session } = state
  const people = state.people ?? []
  const arrived = people.filter((person) => person.connection_id)
  const open = state.gate === 'open'
  const started = state.started_at !== null
  const ready = media.camera !== null && media.mic !== null

  // Les noms des appareils n'apparaissent qu'une fois l'accès accordé.
  useEffect(() => {
    let current = true
    const read = () => void listDevices().then((found) => current && setDevices(found))
    read()
    navigator.mediaDevices?.addEventListener?.('devicechange', read)
    return () => {
      current = false
      navigator.mediaDevices?.removeEventListener?.('devicechange', read)
    }
  }, [media.camera, media.mic])

  async function prepare() {
    if (!media.camera) await media.turnOn('camera')
    if (!media.mic) await media.turnOn('mic')
  }

  const startButton = open ? (
    ready || started ? (
      <Button variant="pill" className="md:w-auto md:px-6" disabled={starting} onClick={onStart}>
        <Play className="size-5" aria-hidden />
        {starting ? 'Ouverture…' : started ? 'Revenir au cours' : 'Démarrer le cours'}
      </Button>
    ) : (
      <Button
        variant="pill"
        className="md:w-auto md:px-6"
        disabled={media.pending !== null}
        onClick={() => void prepare()}
      >
        <Video className="size-5" aria-hidden />
        Allumer caméra et micro
      </Button>
    )
  ) : (
    <Button variant="pill" className="md:w-auto md:px-6" disabled>
      Ouvre à {formatTime(new Date(Date.parse(session.starts_at) - OPENS_MS).toISOString(), session.time_zone)}
    </Button>
  )
  const minutes = Math.ceil((Date.parse(session.starts_at) - now) / 60_000)
  const when = formatTime(session.starts_at, session.time_zone)

  return (
    <CoachLiveShell
      sessionId={session.id}
      eyebrow={
        started
          ? 'Cours en direct'
          : minutes > 0 && minutes < 120
            ? `Début dans ${plural(minutes, 'minute')}`
            : `Le cours est à ${when}`
      }
      title={started ? 'Votre cours est ouvert' : 'Préparer le live'}
      description={session.title}
      action={startButton}
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="relative overflow-hidden rounded-[20px] bg-surface" aria-label="Aperçu">
            <div className="flex aspect-video flex-col items-center justify-center gap-3 px-6 text-center">
              {media.camera ? (
                <LiveVideo
                  track={media.camera}
                  mirrored={media.settings.facing === 'user'}
                  label="Aperçu de votre caméra"
                />
              ) : (
                <>
                  <VideoOff className="size-9 text-accent-ui" strokeWidth={1.5} aria-hidden />
                  <p className="text-sm text-text2">Votre caméra est éteinte</p>
                </>
              )}
            </div>
            {started ? null : (
              <span
                className={cn(OVERLAY, 'absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-bold')}
              >
                <Eye className="size-4" aria-hidden />
                Personne ne vous voit encore
              </span>
            )}
            {media.camera && devices.cameras.length > 1 ? (
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-3 bottom-3 md:hidden"
                aria-label="Changer de caméra"
                onClick={() =>
                  void media.change({
                    facing: media.settings.facing === 'user' ? 'environment' : 'user',
                    cameraId: '',
                  })
                }
              >
                <SwitchCamera className="size-5" aria-hidden />
              </Button>
            ) : null}
          </section>
          {media.problem ? (
            <Notice role="alert" tone="warning" icon={AlertCircle}>
              {mediaProblemText(media.problem.kind, media.problem.problem, true)}
            </Notice>
          ) : null}

          <section className={CARD}>
            <h2 className="text-base font-bold">Image et son</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <DeviceField
                id="live-camera"
                label="Caméra"
                devices={devices.cameras}
                current={media.camera}
                value={media.settings.cameraId}
                onChange={(cameraId) => void media.change({ cameraId })}
              />
              <DeviceField
                id="live-mic"
                label="Micro"
                devices={devices.mics}
                current={media.mic}
                value={media.settings.micId}
                onChange={(micId) => void media.change({ micId })}
              />
            </div>
            {media.mic ? <LevelMeter track={media.mic} /> : null}
            <SwitchRow
              id="live-music"
              label="Mode musique"
              hint="Garde le son de votre musique intact. Portez alors un casque, sinon vos participants entendront un écho."
              checked={media.settings.music}
              onChange={(music) => void media.change({ music })}
            />
          </section>
          <NetworkNotice />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <EntryRequests room={room} state={state} />
          <section className={cn(CARD, 'gap-1.5')}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold">Salle d’attente</h2>
              <Pill>
                {arrived.length} sur {people.length}
              </Pill>
            </div>
            {arrived.length > 0 ? (
              <FoldedPeople items={arrived} moreLabel={`Voir les ${arrived.length} personnes`}>
                {(person) => (
                  <PersonRow
                    key={person.booking_id}
                    name={person.name}
                    guest={person.guest}
                    note="Prêt"
                  />
                )}
              </FoldedPeople>
            ) : (
              <p className="py-2 text-sm text-text2">
                {people.length > 0
                  ? 'Vos participants entrent 15 min avant le cours.'
                  : 'Personne n’est inscrit pour l’instant.'}
              </p>
            )}
          </section>
          <section className={CARD}>
            <div>
              <h2 className="text-base font-bold">Un souci avec le live ?</h2>
              <p className="text-[13px] text-text2">
                Collez un lien Zoom ou Meet, même pendant le cours. Vos participants le voient aussitôt.
              </p>
            </div>
            <Button variant="tonal" onClick={() => setFallback(true)}>
              <Link2 className="size-[18px]" aria-hidden />
              Utiliser un lien de secours
            </Button>
          </section>
        </div>
      </div>
      {fallback ? (
        <FallbackSheet
          room={room}
          onClose={() => setFallback(false)}
          onError={(error) => toast.error(describeCoachError(error))}
        />
      ) : null}
    </CoachLiveShell>
  )
}

function DeviceField({
  id,
  label,
  devices,
  current,
  value,
  onChange,
}: {
  id: string
  label: string
  devices: MediaDeviceInfo[]
  current: MediaStreamTrack | null
  value: string
  onChange: (deviceId: string) => void
}) {
  const active = value || current?.getSettings().deviceId || ''
  return (
    <Field id={id} label={label}>
      <ClassSelect
        id={id}
        value={devices.some((device) => device.deviceId === active) ? active : ''}
        disabled={devices.length === 0}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{devices.length === 0 ? 'À allumer d’abord' : 'Par défaut'}</option>
        {devices.map((device, index) => (
          <option key={device.deviceId} value={device.deviceId}>
            {capitalize(device.label || `${label} ${index + 1}`)}
          </option>
        ))}
      </ClassSelect>
    </Field>
  )
}

function LevelMeter({ track }: { track: MediaStreamTrack }) {
  const [level, setLevel] = useState(0)
  useEffect(() => watchLevel(track, setLevel), [track])
  const lit = Math.round(level * LEVELS)
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Mic className="size-4 text-accent-ui" aria-hidden />
        Niveau du micro
      </p>
      <div
        role="meter"
        aria-label="Niveau du micro"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(level * 100)}
        className="grid grid-flow-col gap-1"
      >
        {Array.from({ length: LEVELS }, (_, index) => (
          <span key={index} className={cn('h-2 rounded-full', index < lit ? 'bg-sage' : 'bg-surface2')} />
        ))}
      </div>
    </div>
  )
}

type NetworkInfo = { downlink?: number; effectiveType?: string }

/** Le navigateur donne une estimation, pas une mesure : on ne parle que si elle est basse. */
function NetworkNotice() {
  const network = (navigator as Navigator & { connection?: NetworkInfo }).connection
  const slow =
    network !== undefined && ((network.downlink ?? 10) < 2 || /2g|3g/.test(network.effectiveType ?? ''))
  return slow ? (
    <Notice tone="warning" icon={Wifi} title="Votre connexion paraît lente.">
      Rapprochez-vous de la box, ou branchez un câble réseau.
    </Notice>
  ) : (
    <Notice icon={Wifi} title="Trois conseils">
      Posez l’appareil à 2 ou 3 m, branchez le chargeur, et préférez un casque sans fil.
    </Notice>
  )
}
