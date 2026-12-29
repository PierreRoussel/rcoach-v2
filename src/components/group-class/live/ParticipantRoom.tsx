import {
  Ban,
  Ellipsis,
  Eye,
  Flag,
  Hand,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { PersonAvatar } from '@/components/group-class/class-ui'
import {
  LiveAudio,
  LiveBadge,
  LiveControl,
  LiveVideo,
  MomentPanel,
  OVERLAY,
  playBlockedAudio,
} from '@/components/group-class/live/live-ui'
import { mediaProblemText } from '@/components/group-class/live/media-problem'
import { ReportSheet } from '@/components/group-class/live/ReportSheet'
import { Button } from '@/components/ui/button'
import { useForcedDark } from '@/design-system'
import { useLiveMoment } from '@/hooks/useLiveMoment'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import type { LocalMedia } from '@/hooks/useLocalMedia'
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock'
import { describeClassError } from '@/lib/group-class/errors'
import type { RemoteTarget } from '@/lib/group-class/live/api'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { cn } from '@/lib/utils'

const HIDE_CONTROLS_MS = 4_000
/** Laisse à l'image allégée le temps de faire effet avant de proposer le son seul. */
const WEAK_PATIENCE_MS = 9_000

type Picture = 'h' | 'l' | 'audio'

/** Commandes visibles 4 s après chaque geste. Au clavier, elles reviennent dès qu'elles ont le focus. */
function useAutoHide() {
  const [visible, setVisible] = useState(true)
  const timer = useRef(0)
  const show = useCallback(() => {
    setVisible(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setVisible(false), HIDE_CONTROLS_MS)
  }, [])
  useEffect(() => {
    timer.current = window.setTimeout(() => setVisible(false), HIDE_CONTROLS_MS)
    const gestures = ['pointermove', 'pointerdown', 'keydown'] as const
    for (const gesture of gestures) window.addEventListener(gesture, show)
    return () => {
      window.clearTimeout(timer.current)
      for (const gesture of gestures) window.removeEventListener(gesture, show)
    }
  }, [show])
  return { visible, show }
}

/** Le cours : le coach en grand, l'exercice et le chrono par-dessus. */
export function ParticipantRoom({
  room,
  state,
  media,
  onLeave,
}: {
  room: LiveRoom
  state: LiveSnapshot
  media: LocalMedia
  onLeave: () => void
}) {
  useForcedDark(true)
  useScreenWakeLock(true)
  const { moment } = useLiveMoment(state)
  const { visible, show } = useAutoHide()
  const [picture, setPicture] = useState<Picture>('h')
  const [sheet, setSheet] = useState<'more' | 'weak' | 'report' | null>(null)
  const [soundBlocked, setSoundBlocked] = useState(false)
  const onBlocked = useCallback(() => setSoundBlocked(true), [])

  const { manager, view } = room
  const { me, session } = state
  const coachName = session.coach_name || 'Le coach'
  const coach = state.coach ?? null
  const cameraTrack = coach?.camera ? view.remote.get(coach.camera) : undefined
  const micTrack = coach?.mic ? view.remote.get(coach.mic) : undefined
  const micOpen = me?.mic_open ?? false
  const cameraBlocked = me?.camera_blocked ?? false

  const targets = useMemo<RemoteTarget[]>(() => {
    if (!coach) return []
    const { connection_id } = coach
    return [
      ...(coach.mic ? [{ connection_id, kind: 'mic' as const, track: coach.mic }] : []),
      ...(coach.camera && picture !== 'audio'
        ? [{ connection_id, kind: 'camera' as const, track: coach.camera, rid: picture }]
        : []),
    ]
    // La connexion du coach change d'identité à chaque lecture : seules ses pistes comptent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coach?.connection_id, coach?.camera, coach?.mic, picture])
  useEffect(() => manager?.receive(targets), [manager, targets])

  // Réseau faible : image allégée d'abord, puis « son seul » si cela ne suffit pas.
  useEffect(() => {
    if (view.network !== 'weak' || picture === 'audio') return
    const timer = window.setTimeout(
      () => (picture === 'h' ? setPicture('l') : setSheet('weak')),
      picture === 'h' ? 0 : WEAK_PATIENCE_MS,
    )
    return () => window.clearTimeout(timer)
  }, [view.network, picture])

  const { turnOff } = media
  useEffect(() => {
    if (cameraBlocked) turnOff('camera')
  }, [cameraBlocked, turnOff])

  // Main levée puis acceptée : le micro s'ouvre. Sinon, c'est à la personne de l'allumer.
  const askedRef = useRef(false)
  const { turnOn } = media
  useEffect(() => {
    if (micOpen && askedRef.current) {
      askedRef.current = false
      void turnOn('mic')
    }
    if (!micOpen) turnOff('mic')
  }, [micOpen, turnOn, turnOff])

  const attempt = (work: Promise<unknown>) =>
    work.catch((error: unknown) => {
      toast.error(describeClassError(error))
    })

  function toggleHand() {
    const up = !me?.hand
    askedRef.current = up
    void attempt(room.act({ action: 'hand', input: { up } }))
  }

  async function block() {
    const confirmed = await requestConfirm({
      title: `Bloquer ${coachName} ?`,
      description: 'Tu sors de ce cours, et ses cours disparaissent de ton compte. Tes réservations avec ce coach sont annulées.',
      confirmLabel: 'Bloquer',
      destructive: true,
    })
    if (confirmed) await attempt(room.act({ action: 'block_coach' }))
  }

  const banner: ReactNode = soundBlocked ? (
    <Banner
      icon={<Volume2 className="size-5" aria-hidden />}
      action={
        <Button
          size="sm"
          onClick={() => {
            playBlockedAudio()
            setSoundBlocked(false)
          }}
        >
          Activer le son
        </Button>
      }
    >
      Ton navigateur a coupé le son.
    </Banner>
  ) : room.offline ? (
    <Banner icon={<WifiOff className="size-5" aria-hidden />}>Connexion perdue. On te reconnecte.</Banner>
  ) : media.interrupted.length > 0 ? (
    <Banner
      icon={<VideoOff className="size-5" aria-hidden />}
      action={
        <Button
          size="sm"
          onClick={() => {
            for (const kind of media.interrupted) if (kind === 'camera' || micOpen) void media.turnOn(kind)
          }}
        >
          Rallumer
        </Button>
      }
    >
      Coupé pendant que tu étais ailleurs.
    </Banner>
  ) : media.problem ? (
    <Banner
      icon={media.problem.kind === 'camera' ? <VideoOff className="size-5" aria-hidden /> : <MicOff className="size-5" aria-hidden />}
      action={
        <Button size="sm" variant="tonal" onClick={media.clearProblem}>
          OK
        </Button>
      }
    >
      {mediaProblemText(media.problem.kind, media.problem.problem)}
    </Banner>
  ) : media.mic ? (
    <Banner icon={<Mic className="size-5 text-sage" aria-hidden />}>
      <strong>Ton micro est ouvert.</strong> Seul ton coach t’entend.
    </Banner>
  ) : micOpen && session.capacity > 1 ? (
    <Banner
      icon={<Mic className="size-5 text-sage" aria-hidden />}
      action={
        <Button size="sm" disabled={media.pending === 'mic'} onClick={() => void media.turnOn('mic')}>
          Ouvrir mon micro
        </Button>
      }
    >
      {coachName} te donne la parole.
    </Banner>
  ) : null

  return (
    <main
      className="fixed inset-0 z-40 h-dvh overflow-hidden bg-background text-foreground"
    >
      <h1 className="sr-only">
        {session.title}, avec {coachName}
      </h1>
      <CoachPicture
        coachName={coachName}
        track={picture === 'audio' ? undefined : cameraTrack}
        text={
          !coach
            ? `${coachName} revient. Garde l’écran ouvert, le chrono continue.`
            : picture === 'audio'
              ? 'Son seul. Le chrono continue.'
              : coach.camera
                ? 'L’image arrive…'
                : `${coachName} a coupé sa caméra.`
        }
      />
      {micTrack ? <LiveAudio track={micTrack} onBlocked={onBlocked} /> : null}

      <div className="absolute top-[max(1rem,env(safe-area-inset-top))] left-4 flex flex-col items-start gap-2 landscape:flex-row">
        <LiveBadge>En direct</LiveBadge>
        <span className={cn(OVERLAY, 'px-3 py-1.5 text-[13px] font-bold')}>{coachName}</span>
      </div>

      {media.camera ? (
        <div className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 flex flex-col items-end gap-2">
          <div className="aspect-[3/4] w-24 overflow-hidden rounded-2xl border-2 border-foreground md:w-32">
            <LiveVideo track={media.camera} mirrored label="Ma caméra" />
          </div>
          <span className={cn(OVERLAY, 'flex items-center gap-1.5 px-2.5 py-1.5 text-[13px] font-bold')}>
            <Eye className="size-4" aria-hidden />
            Seul ton coach te voit
          </span>
        </div>
      ) : null}

      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 landscape:flex-row landscape:items-end landscape:justify-between landscape:p-4">
        <div className="flex flex-col gap-3 px-4 landscape:max-w-[480px] landscape:flex-1 landscape:px-0">
          {banner}
          {moment ? <MomentPanel moment={moment} large className={cn(OVERLAY, 'rounded-[20px] px-5 py-4')} /> : null}
        </div>
        <div
          role="toolbar"
          aria-label="Commandes du cours"
          onFocus={show}
          className={cn(
            'flex justify-around gap-1 bg-background/90 px-2 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] transition-opacity duration-200 focus-within:opacity-100 landscape:gap-3 landscape:rounded-[20px] landscape:px-4 landscape:pb-3.5',
            !visible && 'pointer-events-none opacity-0',
          )}
        >
          <LiveControl
            icon={media.camera ? Video : VideoOff}
            label="Caméra"
            aria-pressed={media.camera !== null}
            disabled={media.pending === 'camera' || cameraBlocked}
            title={cameraBlocked ? `${coachName} a coupé ta caméra` : undefined}
            onClick={() => (media.camera ? media.turnOff('camera') : void media.turnOn('camera'))}
          />
          {micOpen ? (
            <LiveControl
              icon={media.mic ? Mic : MicOff}
              label={media.mic ? 'Micro ouvert' : 'Micro'}
              tone={media.mic ? 'on' : 'default'}
              aria-pressed={media.mic !== null}
              disabled={media.pending === 'mic'}
              onClick={() => (media.mic ? media.turnOff('mic') : void media.turnOn('mic'))}
            />
          ) : (
            <LiveControl
              icon={Hand}
              label={me?.hand ? 'Main levée' : 'Lever la main'}
              tone={me?.hand ? 'on' : 'default'}
              aria-pressed={me?.hand ?? false}
              onClick={toggleHand}
            />
          )}
          <LiveControl
            icon={Volume2}
            label="Son seul"
            tone={picture === 'audio' ? 'on' : 'default'}
            aria-pressed={picture === 'audio'}
            onClick={() => setPicture(picture === 'audio' ? 'h' : 'audio')}
          />
          <LiveControl icon={Ellipsis} label="Plus" onClick={() => setSheet('more')} />
          <LiveControl icon={PhoneOff} label="Quitter" tone="end" onClick={onLeave} />
        </div>
      </div>

      {sheet === 'weak' ? (
        <ClassSheet
          open
          onOpenChange={(open) => !open && setSheet(null)}
          title="Connexion faible"
          description="L’image s’arrête, le chrono continue."
        >
          <Button
            variant="pill"
            onClick={() => {
              setPicture('audio')
              setSheet(null)
            }}
          >
            <Volume2 className="size-5" aria-hidden />
            Garder le son seul
          </Button>
          <Button variant="tonal" onClick={() => setSheet(null)}>
            Réessayer avec l’image
          </Button>
        </ClassSheet>
      ) : null}
      {sheet === 'more' ? (
        <ClassSheet open onOpenChange={(open) => !open && setSheet(null)} title="Un souci ?">
          <Button variant="tonal" onClick={() => setSheet('report')}>
            <Flag className="size-[18px]" aria-hidden />
            Signaler un problème
          </Button>
          {state.role === 'participant' ? (
            <Button
              variant="tonal"
              className="text-destructive"
              onClick={() => {
                setSheet(null)
                void block()
              }}
            >
              <Ban className="size-[18px]" aria-hidden />
              Bloquer ce coach
            </Button>
          ) : null}
          <Button variant="ghost" onClick={() => setSheet(null)}>
            Revenir au cours
          </Button>
        </ClassSheet>
      ) : null}
      {sheet === 'report' ? <ReportSheet room={room} onClose={() => setSheet(null)} /> : null}
    </main>
  )
}

function Banner({ icon, action, children }: { icon: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div role="status" className={cn(OVERLAY, 'flex items-center gap-3 px-4 py-2.5 text-sm')}>
      {icon}
      <p className="min-w-0 flex-1">{children}</p>
      {action}
    </div>
  )
}

/** Plein écran quand l'image et l'écran ont le même sens ; sinon entière, pour ne pas couper le coach. */
function CoachPicture({
  coachName,
  track,
  text,
}: {
  coachName: string
  track: MediaStreamTrack | undefined
  text: string
}) {
  const [upright, setUpright] = useState(false)
  if (!track) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-4 px-8 pb-48 text-center landscape:pb-24">
        <PersonAvatar name={coachName} className="size-24 text-3xl" />
        <p role="status" className="max-w-[320px] text-base font-semibold">
          {text}
        </p>
      </div>
    )
  }
  return (
    <div
      className="size-full"
      onLoadedMetadataCapture={(event) => {
        const { videoWidth, videoHeight } = event.target as HTMLVideoElement
        setUpright(videoHeight > videoWidth)
      }}
    >
      <LiveVideo
        track={track}
        label={`${coachName}, en direct`}
        className={upright ? 'landscape:object-contain' : 'portrait:object-contain'}
      />
    </div>
  )
}
