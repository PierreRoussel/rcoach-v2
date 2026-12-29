import { Clock, Eye, Play, ShieldCheck, Video, VideoOff, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { CARD, InfoRow, Notice, PersonAvatar } from '@/components/group-class/class-ui'
import { LiveVideo } from '@/components/group-class/live/live-ui'
import { mediaProblemText } from '@/components/group-class/live/media-problem'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { PageHeader } from '@/design-system'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import type { LocalMedia } from '@/hooks/useLocalMedia'
import { useNow } from '@/hooks/useNow'
import { describeClassError } from '@/lib/group-class/errors'
import { formatTime } from '@/lib/group-class/format'
import { plural } from '@/lib/group-class/labels'

const COACH_LATE_MS = 10 * 60_000

/** Trois notes : le son marche, et le navigateur l'autorise pour la suite. */
function playChime() {
  if (typeof AudioContext !== 'function') return
  const context = new AudioContext()
  const gain = context.createGain()
  gain.gain.value = 0.15
  gain.connect(context.destination)
  for (const [index, frequency] of [523, 659, 784].entries()) {
    const note = context.createOscillator()
    note.frequency.value = frequency
    note.connect(gain)
    note.start(context.currentTime + index * 0.25)
    note.stop(context.currentTime + index * 0.25 + 0.22)
  }
  window.setTimeout(() => void context.close(), 1_500)
}

/** Avant le cours : image, son, règles. Une fois dedans, le cours s'ouvre tout seul. */
export function ParticipantLobby({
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
  const now = useNow(5_000) + state.offset
  const [accepted, setAccepted] = useState(false)
  const [joining, setJoining] = useState(false)
  const { session, me } = state
  const coach = session.coach_name || 'Le coach'
  const startsAt = Date.parse(session.starts_at)
  const minutes = Math.ceil((startsAt - now) / 60_000)
  const started = state.started_at !== null
  const needsRules = !me?.rules_accepted
  const late = !started && now > startsAt + COACH_LATE_MS

  async function enter() {
    setJoining(true)
    try {
      await room.join({ coach: false, acceptRules: needsRules })
    } catch (error) {
      toast.error(describeClassError(error))
      room.retry()
    } finally {
      setJoining(false)
    }
  }

  const waiting = room.connected
    ? started
      ? 'Ouverture du cours…'
      : late
        ? `${coach} n’est pas encore là. Tu peux rester ici : le cours s’ouvrira tout seul.`
        : minutes > 0
          ? `${coach} ouvre le cours dans ${plural(minutes, 'minute')}. Tu entreras tout seul.`
          : `${coach} va ouvrir le cours. Tu entreras tout seul.`
    : started
      ? `${coach} a déjà commencé. Entre quand tu veux.`
      : 'Installe-toi, puis entre en salle d’attente.'

  return (
    <PublicClassShell
      returnTo={`/live/${session.id}`}
      dock={
        room.connected ? (
          <Button variant="tonal" className="bg-surface" onClick={onLeave}>
            Quitter la salle d’attente
          </Button>
        ) : (
          <Button
            variant="pill"
            disabled={joining || (needsRules && !accepted)}
            onClick={() => void enter()}
          >
            {joining ? 'Connexion…' : started ? 'Entrer dans le cours' : 'Entrer en salle d’attente'}
          </Button>
        )
      }
    >
      <PageHeader
        eyebrow={started ? 'En direct maintenant' : `Début à ${formatTime(session.starts_at, session.time_zone)}`}
        title={me?.name ? `Prêt, ${me.name} ?` : 'Prêt ?'}
        description={session.title}
      />
      <Notice icon={Clock} tone={late ? 'warning' : room.connected ? 'success' : 'default'}>
        {waiting}
      </Notice>

      <section className="overflow-hidden rounded-[20px] bg-surface" aria-label="Ma caméra">
        <div className="flex aspect-video flex-col items-center justify-center gap-3">
          {media.camera ? (
            <LiveVideo track={media.camera} mirrored label="Aperçu de ma caméra" />
          ) : (
            <>
              <PersonAvatar name={me?.name ?? ''} className="size-14 text-lg" />
              <p className="text-sm text-text2">Ta caméra est éteinte</p>
            </>
          )}
        </div>
        <div className="p-3">
          <Button
            variant="tonal"
            className="w-full"
            disabled={media.pending === 'camera'}
            onClick={() => (media.camera ? media.turnOff('camera') : void media.turnOn('camera'))}
          >
            {media.camera ? <VideoOff className="size-[18px]" aria-hidden /> : <Video className="size-[18px]" aria-hidden />}
            {media.camera ? 'Éteindre ma caméra' : 'Allumer ma caméra'}
          </Button>
        </div>
      </section>
      {media.problem ? (
        <Notice tone="warning" role="alert" icon={VideoOff}>
          {mediaProblemText(media.problem.kind, media.problem.problem)}
        </Notice>
      ) : null}
      <Notice icon={Eye} title="Seul ton coach peut te voir.">
        Les autres participants ne te voient pas. Tu peux suivre sans caméra.
      </Notice>

      <section className={CARD}>
        <InfoRow icon={Volume2} title="Tester le son">
          Trois notes courtes. Monte le volume si tu ne les entends pas.
        </InfoRow>
        <Button variant="tonal" onClick={playChime}>
          <Play className="size-[18px]" aria-hidden />
          Écouter
        </Button>
      </section>

      {needsRules && !room.connected ? (
        <section className={CARD}>
          <InfoRow icon={ShieldCheck} title="Les règles du live">
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              <li>Ni enregistrement, ni capture d’écran. RCoach n’enregistre rien.</li>
              <li>Une tenue et des propos corrects. Le coach peut faire sortir quelqu’un.</li>
              <li>Tu t’entraînes à ton rythme, et tu t’arrêtes en cas de douleur.</li>
            </ul>
          </InfoRow>
          <label htmlFor="live-rules" className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-bold">
            <Checkbox id="live-rules" checked={accepted} onCheckedChange={(value) => setAccepted(value === true)} />
            J’accepte ces règles
          </label>
        </section>
      ) : null}
    </PublicClassShell>
  )
}
