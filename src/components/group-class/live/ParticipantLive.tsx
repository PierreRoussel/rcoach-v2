import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CalendarDays,
  CalendarX,
  Check,
  Hourglass,
  LogOut,
  Radio,
  TabletSmartphone,
  UserMinus,
  Video,
  Volume2,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { CARD, DeadEnd, InfoRow, StatusHero } from '@/components/group-class/class-ui'
import { ParticipantEnd } from '@/components/group-class/live/ParticipantEnd'
import { ParticipantLobby } from '@/components/group-class/live/ParticipantLobby'
import { ParticipantPayment } from '@/components/group-class/live/ParticipantPayment'
import { ParticipantRoom } from '@/components/group-class/live/ParticipantRoom'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { Button } from '@/components/ui/button'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import { useLiveSending } from '@/hooks/useLiveSending'
import { useLocalMedia } from '@/hooks/useLocalMedia'
import { describeClassError } from '@/lib/group-class/errors'
import { formatTime } from '@/lib/group-class/format'
import { slotDay, slotHours } from '@/lib/group-class/labels'
import { guestApi } from '@/lib/group-class/live/api'
import { canUseLive } from '@/lib/group-class/live/media'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { requestConfirm } from '@/lib/ui/confirm-store'

const ENTRY_OPENS_MS = 15 * 60_000

/** Tout le parcours d'un inscrit ou d'un invité, de la réservation à la fin du cours. */
export function ParticipantLive({
  room,
  state,
  guestToken,
  onForget,
}: {
  room: LiveRoom
  state: LiveSnapshot
  guestToken: string | null
  onForget: () => void
}) {
  const media = useLocalMedia({ coach: false })
  const [left, setLeft] = useState(false)
  const live = room.connected && state.started_at !== null
  useLiveSending(room.manager, 'camera', media.camera, live && !state.me?.camera_blocked)
  useLiveSending(room.manager, 'mic', media.mic, live && Boolean(state.me?.mic_open))

  const { session } = state
  const returnTo = `/live/${session.id}`
  const coach = session.coach_name || 'Le coach'

  async function leave() {
    media.turnOff('camera')
    media.turnOff('mic')
    setLeft(true)
    await room.leave()
  }
  const otherDates = state.share_token ? (
    <Button variant="pill" asChild>
      <Link to="/cours/$token" params={{ token: state.share_token }}>
        Voir les autres dates
      </Link>
    </Button>
  ) : null
  const deadEnd = (props: Parameters<typeof DeadEnd>[0], dock: ReactNode = null) => (
    <PublicClassShell returnTo={returnTo} dock={dock}>
      <DeadEnd {...props} />
    </PublicClassShell>
  )

  switch (state.gate) {
    case 'cancelled':
      return deadEnd(
        {
          icon: CalendarX,
          eyebrow: session.title,
          title: 'Séance annulée',
          children: state.session.cancel_reason ? `Motif : ${state.session.cancel_reason}` : `${coach} a annulé ce cours.`,
        },
        otherDates,
      )
    case 'removed':
    case 'refused':
      return deadEnd({
        icon: UserMinus,
        eyebrow: session.title,
        title: 'Tu ne peux pas suivre ce cours',
        children:
          state.gate === 'refused'
            ? `${coach} n’a pas accepté ta demande.`
            : `${coach} a retiré ta place. Contacte ton coach si c’est une erreur.`,
      })
    case 'pending':
      return (
        <PublicClassShell
          returnTo={returnTo}
          dock={
            <Button variant="tonal" className="bg-surface" onClick={onForget}>
              Annuler ma demande
            </Button>
          }
        >
          <DeadEnd icon={Hourglass} eyebrow="Demande envoyée" title={`${coach} va te faire entrer`}>
            Le cours est peut-être en train de se donner : cela peut prendre une minute. Garde cette page ouverte.
          </DeadEnd>
          <section className={CARD}>
            <InfoRow icon={Volume2} title="Monte le son">
              Et fais un peu de place autour de toi.
            </InfoRow>
          </section>
        </PublicClassShell>
      )
    case 'waitlisted':
      return deadEnd(
        {
          icon: Hourglass,
          eyebrow: session.title,
          title: 'Tu es en liste d’attente',
          children: 'Si une place se libère, tu pourras entrer ici.',
        },
        <Button variant="pill" asChild>
          <Link to="/app/cours/$sessionId" params={{ sessionId: session.id }}>
            Voir ma réservation
          </Link>
        </Button>,
      )
    case 'none':
      return deadEnd(
        {
          icon: CalendarX,
          eyebrow: session.title,
          title: 'Ta réservation est annulée',
          children: 'Tu peux réserver une autre date.',
        },
        otherDates,
      )
    case 'external':
      return deadEnd(
        {
          icon: Video,
          eyebrow: session.title,
          title: 'Le cours se passe ailleurs',
          children: `${coach} donne ce cours avec un autre lien.`,
        },
        state.online_url ? (
          <Button variant="pill" asChild>
            <a href={state.online_url} target="_blank" rel="noopener noreferrer">
              <Video className="size-5" aria-hidden />
              Rejoindre la visio
            </a>
          </Button>
        ) : null,
      )
    case 'payment':
    case 'too_early':
      return <Booked room={room} state={state} guestToken={guestToken} returnTo={returnTo} />
    case 'ended':
      return <ParticipantEnd room={room} state={state} guestToken={guestToken} onClaimed={onForget} />
  }

  if (!canUseLive()) {
    return deadEnd({
      icon: Video,
      title: 'Ce navigateur ne lit pas le direct',
      children: 'Ouvre ce lien dans une version récente de Chrome, Safari, Edge ou Firefox.',
    })
  }
  if (room.lost === 'replaced' && !room.connected) {
    return deadEnd(
      {
        icon: TabletSmartphone,
        title: 'Ouvert sur un autre appareil',
        children: 'Une réservation sert à une personne à la fois. Si c’est bien toi, reprends le cours ici : l’autre écran s’arrête.',
      },
      <Button
        variant="pill"
        onClick={() => void room.join({ coach: false }).catch((error) => toast.error(describeClassError(error)))}
      >
        Continuer ici
      </Button>,
    )
  }
  if (left && !room.connected) {
    return deadEnd(
      {
        icon: LogOut,
        eyebrow: session.title,
        title: 'Tu as quitté le cours',
        children: 'Tu peux revenir jusqu’à la fin.',
      },
      <Button
        variant="pill"
        onClick={() =>
          void room
            .join({ coach: false })
            .then(() => setLeft(false))
            .catch((error) => toast.error(describeClassError(error)))
        }
      >
        Revenir
      </Button>,
    )
  }
  return live ? (
    <ParticipantRoom room={room} state={state} media={media} onLeave={() => void leave()} />
  ) : (
    <ParticipantLobby room={room} state={state} media={media} onLeave={() => void leave()} />
  )
}

/** Place réservée, cours pas encore ouvert. Pour un invité, c'est sa page de réservation. */
function Booked({
  room,
  state,
  guestToken,
  returnTo,
}: {
  room: LiveRoom
  state: LiveSnapshot
  guestToken: string | null
  returnTo: string
}) {
  const { nhost } = useAuth()
  const { session } = state
  const guest = state.role === 'guest'
  const opensAt = new Date(Date.parse(session.starts_at) - ENTRY_OPENS_MS).toISOString()
  const cancel = useMutation({
    mutationFn: () => guestApi.cancel(nhost, guestToken!),
    onSuccess: () => room.retry(),
    onError: (error) => toast.error(describeClassError(error)),
  })

  async function askCancel() {
    const confirmed = await requestConfirm({
      title: 'Annuler ta réservation ?',
      description: 'Ta place est libérée et ton lien personnel ne marche plus.',
      confirmLabel: 'Annuler ma réservation',
      cancelLabel: 'Garder ma place',
      destructive: true,
    })
    if (confirmed) cancel.mutate()
  }

  return (
    <PublicClassShell
      returnTo={returnTo}
      dock={
        guest ? null : (
          <Button variant="pill" asChild>
            <Link to="/app/cours/$sessionId" params={{ sessionId: session.id }}>
              Voir ma réservation
            </Link>
          </Button>
        )
      }
    >
      {state.gate === 'payment' ? (
        <StatusHero icon={Hourglass} tone="neutral" title="Presque prêt">
          Le coach doit encore valider ta place. Cette page s’ouvrira ensuite.
        </StatusHero>
      ) : (
        <StatusHero icon={Check} title="Ta place est réservée">
          {guest ? 'Garde cette page, ou le lien reçu par email : il ouvre le cours, sans mot de passe.' : session.title}
        </StatusHero>
      )}
      <section className={CARD} aria-label="Informations du cours">
        {guest ? <h2 className="text-base font-bold">{session.title}</h2> : null}
        <InfoRow icon={CalendarDays} title={slotDay(session)}>
          {slotHours(session)}
        </InfoRow>
        <InfoRow icon={Radio} title={`Entrée à partir de ${formatTime(opensAt, session.time_zone)}`}>
          Sur téléphone, tablette ou ordinateur
        </InfoRow>
      </section>
      <ParticipantPayment room={room} state={state} />
      {guest && Date.parse(session.starts_at) > Date.parse(state.server_now) ? (
        <Button
          variant="ghost"
          className="text-destructive"
          disabled={cancel.isPending}
          onClick={() => void askCancel()}
        >
          Annuler ma réservation
        </Button>
      ) : null}
    </PublicClassShell>
  )
}
