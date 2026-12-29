import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarDays, Check, Clock } from 'lucide-react'
import { toast } from 'sonner'

import { CARD, DeadEnd, InfoRow, StatusHero } from '@/components/group-class/class-ui'
import { ParticipantPayment } from '@/components/group-class/live/ParticipantPayment'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { Button } from '@/components/ui/button'
import { usePublicGroupClass } from '@/hooks/useGroupClassBookings'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import { freeSeats } from '@/lib/group-class/booking'
import { describeClassError } from '@/lib/group-class/errors'
import { formatDayShort, formatTime } from '@/lib/group-class/format'
import { plural, seatsLeft, slotDay } from '@/lib/group-class/labels'
import { liveApi } from '@/lib/group-class/live/api'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Après le cours : la durée, puis le récap, ou un compte gratuit pour garder la séance. */
export function ParticipantEnd({
  room,
  state,
  guestToken,
  onClaimed,
}: {
  room: LiveRoom
  state: LiveSnapshot
  guestToken: string | null
  onClaimed: () => void
}) {
  const { nhost, isAuthenticated } = useAuth()
  const { session, me } = state
  const publicClass = usePublicGroupClass(state.share_token ?? '', null)
  const dates = publicClass.data && !publicClass.data.restricted ? publicClass.data.sessions : []
  const next = dates.find(
    (item) => item.id !== session.id && item.starts_at > session.ends_at && item.status === 'scheduled',
  )
  const claim = useMutation({
    mutationFn: () => liveApi.claimGuest(nhost, guestToken!),
    onSuccess: () => {
      toast.success('La séance est dans ton compte.')
      onClaimed()
    },
    onError: (error) => toast.error(describeClassError(error)),
  })

  const followed = Math.round((me?.seconds ?? 0) / 60)
  const guest = state.role === 'guest'
  const returnTo = `/live/${session.id}`
  const bookNext =
    next && state.share_token ? (
      <Button variant={guest ? 'pill' : 'tonal'} asChild>
        <Link to="/cours/$token" params={{ token: state.share_token }} search={{ seance: next.id }}>
          {next.my_status === 'confirmed' ? 'Voir la prochaine date' : `Réserver le ${formatDayShort(next.starts_at, next.time_zone)}`}
        </Link>
      </Button>
    ) : null

  return (
    <PublicClassShell
      returnTo={returnTo}
      dock={
        guest ? (
          bookNext
        ) : (
          <Button variant="pill" asChild>
            <Link to="/app/cours/$sessionId" params={{ sessionId: session.id }}>
              Voir ma séance
            </Link>
          </Button>
        )
      }
    >
      {followed > 0 ? (
        <StatusHero icon={Check} title={me?.name ? `Bravo ${me.name}` : 'Bravo'}>
          {plural(followed, 'minute')} avec {session.coach_name || 'ton coach'}, {session.title.toLowerCase()}.
        </StatusHero>
      ) : (
        <DeadEnd icon={Clock} title="Le cours est terminé">
          {state.started_at ? 'Tu ne l’as pas suivi cette fois.' : 'Il n’a pas eu lieu en direct.'}
        </DeadEnd>
      )}
      <ParticipantPayment room={room} state={state} />
      {guest && followed > 0 ? (
        <section className={CARD}>
          <div>
            <h2 className="text-base font-bold">Garder cette séance ?</h2>
            <p className="text-sm text-text2">
              Avec un compte gratuit, elle rejoint ton historique et tu compares ton cardio la prochaine fois. Tu
              as 30 jours pour le faire.
            </p>
          </div>
          {isAuthenticated ? (
            <Button variant="tonal" disabled={claim.isPending} onClick={() => claim.mutate()}>
              {claim.isPending ? 'Ajout…' : 'Ajouter à mon compte'}
            </Button>
          ) : (
            <Button variant="tonal" asChild>
              <Link to="/auth/register" search={{ returnTo }}>
                Créer mon compte gratuit
              </Link>
            </Button>
          )}
        </section>
      ) : null}
      {next ? (
        <section className={CARD} aria-labelledby="next-date">
          <h2 id="next-date" className="text-base font-bold">
            Prochaine date
          </h2>
          <InfoRow icon={CalendarDays} title={slotDay(next)}>
            {formatTime(next.starts_at, next.time_zone)}, {seatsLeft(freeSeats(next))}
          </InfoRow>
          {guest ? null : bookNext}
        </section>
      ) : null}
    </PublicClassShell>
  )
}
