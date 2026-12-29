import { Link } from '@tanstack/react-router'
import { CalendarX, ExternalLink, TabletSmartphone, Video } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { CARD, DeadEnd } from '@/components/group-class/class-ui'
import { CoachLiveShell } from '@/components/group-class/live/CoachLiveShell'
import { CoachPrepare } from '@/components/group-class/live/CoachPrepare'
import { CoachRoom } from '@/components/group-class/live/CoachRoom'
import { CoachSummary } from '@/components/group-class/live/CoachSummary'
import { Button } from '@/components/ui/button'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import { useLiveSending } from '@/hooks/useLiveSending'
import { useLocalMedia } from '@/hooks/useLocalMedia'
import { describeCoachError } from '@/lib/group-class/errors'
import { canUseLive } from '@/lib/group-class/live/media'

/** Le live côté coach : préparer, donner le cours, puis le bilan. */
export function CoachLive({ room, state }: { room: LiveRoom; state: LiveSnapshot }) {
  const media = useLocalMedia({ coach: true })
  const [starting, setStarting] = useState(false)
  useLiveSending(room.manager, 'camera', media.camera, room.connected)
  useLiveSending(room.manager, 'mic', media.mic, room.connected)
  const { session } = state

  async function start() {
    setStarting(true)
    try {
      await room.join({ coach: true })
      await room.act({ action: 'start' })
    } catch (error) {
      toast.error(describeCoachError(error))
      await room.leave()
    } finally {
      setStarting(false)
    }
  }

  const sessionLink = (
    <Button variant="pill" asChild className="md:w-auto md:px-6">
      <Link to="/coach/classes/sessions/$sessionId" params={{ sessionId: session.id }}>
        Voir la séance
      </Link>
    </Button>
  )
  const deadEnd = (props: Parameters<typeof DeadEnd>[0], action = sessionLink) => (
    <CoachLiveShell sessionId={session.id} eyebrow="Cours en direct" title={session.title} action={action}>
      <section className={CARD}>
        <DeadEnd {...props} />
      </section>
    </CoachLiveShell>
  )

  if (state.gate === 'cancelled') return deadEnd({ icon: CalendarX, title: 'Séance annulée' })
  if (state.gate === 'ended') return <CoachSummary state={state} />
  if (state.gate === 'external') {
    return deadEnd(
      {
        icon: Video,
        title: 'Ce cours se passe avec votre lien',
        children: 'Vos participants le voient dans leur réservation. Les présences se notent à la main, dans l’appel.',
      },
      state.online_url ? (
        <Button variant="pill" asChild className="md:w-auto md:px-6">
          <a href={state.online_url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-5" aria-hidden />
            Ouvrir ma visio
          </a>
        </Button>
      ) : (
        sessionLink
      ),
    )
  }
  if (!canUseLive()) {
    return deadEnd({
      icon: Video,
      title: 'Ce navigateur ne sait pas donner un live',
      children: 'Ouvrez cette page dans une version récente de Chrome, Safari, Edge ou Firefox.',
    })
  }
  if (room.lost === 'replaced' && !room.connected) {
    return deadEnd(
      {
        icon: TabletSmartphone,
        title: 'Ouvert sur un autre appareil',
        children: 'Vous donnez ce cours ailleurs. Si vous reprenez ici, l’autre écran s’arrête.',
      },
      <Button variant="pill" className="md:w-auto md:px-6" disabled={starting} onClick={() => void start()}>
        Continuer ici
      </Button>,
    )
  }
  return room.connected && state.started_at ? (
    <CoachRoom room={room} state={state} media={media} />
  ) : (
    <CoachPrepare room={room} state={state} media={media} starting={starting} onStart={() => void start()} />
  )
}
