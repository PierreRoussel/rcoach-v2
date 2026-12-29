import { createFileRoute, Link } from '@tanstack/react-router'
import {
  Bell,
  CalendarClock,
  CalendarX,
  Check,
  CircleCheck,
  Hourglass,
  Info,
  MapPin,
  Play,
  Radio,
  Video,
  X,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { AgendaButton } from '@/components/group-class/AgendaButton'
import { CancelBookingSheet } from '@/components/group-class/CancelBookingSheet'
import {
  BackLink,
  CARD,
  Notice,
  PriceRow,
  ProgramCard,
  SessionInfoRows,
  StatusHero,
} from '@/components/group-class/class-ui'
import { PaymentCard } from '@/components/group-class/PaymentCard'
import { HistorySwitch } from '@/components/group-class/HistorySwitch'
import { InviteButton } from '@/components/group-class/invite/InviteButton'
import { Button } from '@/components/ui/button'
import { ListSkeleton, Pill, QueryErrorState } from '@/design-system'
import { useAcknowledged } from '@/hooks/useAcknowledged'
import {
  useBookGroupClass,
  useConfirmMyAttendance,
  useMyGroupClassBookings,
  useSetBookingOptions,
} from '@/hooks/useGroupClassBookings'
import { useNow } from '@/hooks/useNow'
import { useStartGroupClassWorkout } from '@/hooks/useStartGroupClassWorkout'
import {
  AFTER_CLASS_WINDOW_MS,
  CHECK_IN_OPENS_MS,
  changedKey,
  endOf,
  freeSeats,
  isPromotionFrozen,
  promotionLimitLabel,
  startOf,
} from '@/lib/group-class/booking'
import { describeClassError } from '@/lib/group-class/errors'
import { formatTime, localDateKey } from '@/lib/group-class/format'
import { slotDay } from '@/lib/group-class/labels'
import { awaitsPayment, hidesClassPayment } from '@/lib/group-class/payment'
import { programLines } from '@/lib/group-class/program'
import type { MyBooking } from '@/lib/group-class/types'
import { mapUrl } from '@/lib/group-class/urls'

export const Route = createFileRoute('/app/cours/$sessionId')({
  component: BookingPage,
})

const BackToPlanning = () => <BackLink to="/app/planning" search={{ filtre: 'cours' }} label="Planning" />

function BookingPage() {
  const { sessionId } = Route.useParams()
  const query = useMyGroupClassBookings()
  const [cancelled, setCancelled] = useState<MyBooking | null>(null)
  const booking = query.data?.bookings.find((item) => item.id === sessionId)

  if (cancelled) return <CancelledByMe booking={cancelled} />
  if (query.isPending) return <ListSkeleton rows={4} label="Chargement de ta réservation" />
  if (query.error && !booking) {
    return (
      <QueryErrorState
        error={query.error}
        fallbackMessage={describeClassError(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  }
  if (!booking) {
    return (
      <div className="flex flex-col gap-4 pb-8">
        <BackToPlanning />
        <section className={CARD}>
          <h1 className="text-xl font-bold">Réservation introuvable</h1>
          <p className="text-[15px] text-text2">
            Elle a peut-être été prise avec un autre compte. Tes réservations sont dans le planning.
          </p>
          <Button variant="pill" asChild>
            <Link to="/app/planning" search={{ filtre: 'cours' }}>
              Voir mon planning
            </Link>
          </Button>
        </section>
      </div>
    )
  }
  return <BookingDetail booking={booking} onCancelled={() => setCancelled(booking)} />
}

function CancelledByMe({ booking }: { booking: MyBooking }) {
  const waiting = booking.my_status === 'waitlisted'
  return (
    <div className="flex flex-col gap-4 pb-8">
      <BackToPlanning />
      <StatusHero icon={Check} title={waiting ? 'Tu as quitté la liste' : 'Réservation annulée'}>
        {booking.title}, {slotDay(booking, { year: false }).toLowerCase()}.
      </StatusHero>
      {booking.share_token ? (
        <Button variant="pill" asChild>
          <Link to="/cours/$token" params={{ token: booking.share_token }}>
            Voir les autres dates
          </Link>
        </Button>
      ) : null}
    </div>
  )
}

function statusPill(booking: MyBooking): ReactNode {
  if (booking.status === 'cancelled' || booking.my_status === 'cancelled_by_coach') {
    return (
      <Pill className="self-start bg-soft-peach text-soft-peach-fg">
        <CalendarX className="size-3.5" aria-hidden />
        Séance annulée
      </Pill>
    )
  }
  if (booking.my_status === 'confirmed') {
    return (
      <Pill tone="secondary" className="self-start">
        <Check className="size-3.5" aria-hidden />
        {booking.attendance === 'present' ? 'Présent' : 'Place confirmée'}
      </Pill>
    )
  }
  if (booking.my_status === 'waitlisted') {
    return (
      <Pill tone="accent" className="self-start">
        <Hourglass className="size-3.5" aria-hidden />
        Liste d’attente{booking.position ? `, rang ${booking.position}` : ''}
      </Pill>
    )
  }
  return (
    <Pill className="self-start">
      <X className="size-3.5" aria-hidden />
      {booking.my_status === 'expired' ? 'Pas de place cette fois' : 'Réservation annulée'}
    </Pill>
  )
}

function changeText(booking: MyBooking): string {
  const before = booking.previous_starts_at
  if (!before) return 'Le lieu ou la durée a changé.'
  const zone = booking.time_zone
  return localDateKey(before, zone) === localDateKey(booking.starts_at, zone)
    ? `Nouvel horaire : ${formatTime(booking.starts_at, zone)} au lieu de ${formatTime(before, zone)}.`
    : `Nouvelle date, à la place du ${slotDay({ ...booking, starts_at: before }, { year: false }).toLowerCase()}.`
}

function BookingDetail({ booking, onCancelled }: { booking: MyBooking; onCancelled: () => void }) {
  const now = useNow(30_000)
  const [cancelling, setCancelling] = useState(false)
  const { isAcknowledged, acknowledge } = useAcknowledged()
  const options = useSetBookingOptions()
  const attendance = useConfirmMyAttendance()
  const book = useBookGroupClass()
  const { start, isStarting } = useStartGroupClassWorkout()

  const coach = booking.coach_name || 'le coach'
  const over = endOf(booking) <= now
  const started = startOf(booking) <= now
  const cancelled = booking.status === 'cancelled' || booking.my_status === 'cancelled_by_coach'
  const confirmed = !cancelled && booking.my_status === 'confirmed'
  const waiting = !cancelled && booking.my_status === 'waitlisted' && !started
  const seatFreed = waiting && freeSeats(booking) > 0
  const frozen = isPromotionFrozen(booking, now)
  const changed = confirmed && !started && booking.changed_at !== null && !isAcknowledged(changedKey(booking))
  const gated = confirmed && awaitsPayment(booking)
  const lines = confirmed ? programLines(booking.content_snapshot) : []
  const canTrack = lines.length > 0 && !over && now >= startOf(booking) - CHECK_IN_OPENS_MS
  const asksPresence =
    confirmed && over && booking.attendance === null && now <= endOf(booking) + AFTER_CLASS_WINDOW_MS

  const onError = (error: unknown) => toast.error(describeClassError(error))
  const otherDates = (label: string, variant: 'pill' | 'tonal' = 'pill') =>
    booking.share_token ? (
      <Button variant={variant} asChild>
        <Link to="/cours/$token" params={{ token: booking.share_token }}>
          {label}
        </Link>
      </Button>
    ) : null

  let notice: ReactNode = null
  if (cancelled) {
    notice = (
      <Notice tone="warning" icon={Info} title={`${booking.coach_name || 'Le coach'} a annulé cette séance.`}>
        {booking.cancel_reason ? `Motif : ${booking.cancel_reason}` : null}
      </Notice>
    )
  } else if (changed) {
    notice = (
      <Notice tone="warning" icon={CalendarClock} title={changeText(booking)}>
        Si cela ne te va plus, tu peux annuler sans mention « tardive ».
      </Notice>
    )
  } else if (seatFreed) {
    notice = (
      <Notice tone="warning" icon={Bell} title="Une place s’est libérée : premier arrivé, premier servi.">
        Le cours commence à {formatTime(booking.starts_at, booking.time_zone)}.
      </Notice>
    )
  } else if (waiting) {
    notice = (
      <Notice icon={Info}>
        {frozen
          ? 'Le cours approche : si une place se libère, elle va au premier qui la prend. Garde cette page ouverte.'
          : `Si une place se libère avant ${promotionLimitLabel(booking)}, elle est à toi et tu reçois un email.`}
      </Notice>
    )
  } else if (confirmed && booking.promoted && !started) {
    notice = (
      <Notice tone="success" icon={CircleCheck} title="Une place s’est libérée, elle est à toi.">
        {frozen ? null : `Tu peux annuler sans mention « tardive » jusqu’à ${promotionLimitLabel(booking)}.`}
      </Notice>
    )
  } else if (gated && !over) {
    notice = (
      <Notice icon={Hourglass}>
        Le coach doit encore valider ta place. {booking.live ? 'Le live s’ouvrira ensuite.' : 'Le lien de la visio apparaîtra ici.'}
      </Notice>
    )
  } else if (booking.my_status === 'removed_by_coach') {
    notice = <Notice icon={Info}>Le coach a retiré ta réservation. Contacte-le si c’est une erreur.</Notice>
  }

  let action: ReactNode = null
  if (cancelled || booking.my_status === 'cancelled_by_user' || booking.my_status === 'expired') {
    action = otherDates('Voir les autres dates')
  } else if (seatFreed && booking.share_token) {
    const token = booking.share_token
    action = (
      <Button
        variant="pill"
        disabled={book.isPending}
        onClick={() =>
          book.mutate(
            { token, sessionIds: [booking.id], historyOptOut: booking.history_opt_out },
            {
              onSuccess: ({ results: [result] }) =>
                result?.status === 'confirmed'
                  ? toast.success('La place est à toi.')
                  : toast('Quelqu’un a été plus rapide. Tu gardes ton rang.'),
              onError,
            },
          )
        }
      >
        {book.isPending ? 'Réservation…' : 'Prendre la place'}
      </Button>
    )
  } else if (waiting) {
    action = otherDates('Voir les autres dates')
  } else if (changed) {
    action = (
      <Button variant="pill" onClick={() => acknowledge(changedKey(booking))}>
        Garder ma place
      </Button>
    )
  } else if (booking.workout) {
    action = (
      <Button variant="pill" asChild>
        <Link to="/app/workouts/$workoutId" params={{ workoutId: booking.workout.id }} search={{ recap: 1 }}>
          Voir mon récap
        </Link>
      </Button>
    )
  } else if (asksPresence) {
    action = (
      <section className={CARD}>
        <div>
          <h2 className="text-xl font-bold">Tu y étais ?</h2>
          <p className="text-sm text-text2">
            {booking.history_opt_out
              ? 'Ta réponse est visible par le coach.'
              : '« Oui » ajoute la séance à ton historique.'}
          </p>
        </div>
        <Button
          variant="pill"
          disabled={attendance.isPending}
          onClick={() => attendance.mutate({ sessionId: booking.id, present: true }, { onError })}
        >
          <Check className="size-5" aria-hidden />
          Oui, j’y étais
        </Button>
        <Button
          variant="tonal"
          disabled={attendance.isPending}
          onClick={() => attendance.mutate({ sessionId: booking.id, present: false }, { onError })}
        >
          Non, je n’y étais pas
        </Button>
      </section>
    )
  } else if (confirmed && !over && booking.live && !booking.live_ended) {
    action = (
      <Button variant="pill" asChild>
        <Link to="/live/$sessionId" params={{ sessionId: booking.id }}>
          <Radio className="size-5" aria-hidden />
          Rejoindre le live
        </Link>
      </Button>
    )
  } else if (confirmed && !over && !booking.live && booking.online_url) {
    action = (
      <Button variant="pill" asChild>
        <a href={booking.online_url} target="_blank" rel="noopener noreferrer">
          <Video className="size-5" aria-hidden />
          Rejoindre la visio
        </a>
      </Button>
    )
  } else if (confirmed && !over && (booking.venue || booking.venue_address)) {
    action = (
      <Button variant="pill" asChild>
        <a href={mapUrl(booking.venue, booking.venue_address)} target="_blank" rel="noopener noreferrer">
          <MapPin className="size-5" aria-hidden />
          Voir l’itinéraire
        </a>
      </Button>
    )
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      <BackToPlanning />
      <header className="flex flex-col gap-2">
        {statusPill(booking)}
        <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.01em]">{booking.title}</h1>
        {booking.coach_name ? <p className="text-sm text-text2">Cours avec {booking.coach_name}</p> : null}
      </header>
      {notice}
      <section className={CARD} aria-label="Informations du cours">
        <SessionInfoRows
          session={booking}
          online={booking.online}
          onlineNote={
            gated
              ? booking.live
                ? 'Le live s’ouvre une fois ta place validée par le coach.'
                : 'Lien visible une fois ta place validée par le coach.'
              : confirmed
                ? booking.live
                  ? 'Rien à installer. Entrée 15 min avant le cours.'
                  : 'Le bouton ci-dessous ouvre la visio.'
                : booking.live
                  ? 'Entrée possible une fois ta place confirmée.'
                  : 'Lien visible une fois ta place confirmée.'
          }
          cancelled={cancelled}
        />
        {cancelled ? null : (
          <PriceRow
            price={booking.price_label}
            session={booking}
            direct={booking.payment_tracked}
            required={booking.payment_required}
          />
        )}
        {confirmed && !started ? (
          <AgendaButton sessions={[booking]} title={booking.title} coachName={booking.coach_name} />
        ) : null}
        {confirmed && !started && booking.share_token ? (
          <InviteButton
            invite={{
              title: booking.title,
              coachName: booking.coach_name,
              token: booking.share_token,
              sessionId: booking.id,
              from: 'participant',
              slot: booking,
            }}
          />
        ) : null}
      </section>
      {confirmed && booking.payment_tracked && !hidesClassPayment(booking) ? (
        <PaymentCard booking={booking} />
      ) : null}
      {confirmed && !over ? (
        <section className={CARD}>
          <HistorySwitch
            id="booking-history"
            optOut={options.isPending ? Boolean(options.variables.history_opt_out) : booking.history_opt_out}
            disabled={options.isPending}
            onChange={(history_opt_out) =>
              options.mutate({ sessionId: booking.id, history_opt_out }, { onError })
            }
          />
        </section>
      ) : null}
      <ProgramCard lines={lines} hint={`Le contenu prévu par ${coach}, sans être compté comme réalisé.`} />
      {canTrack ? (
        <Button variant="tonal" className="bg-surface" disabled={isStarting} onClick={() => void start(booking)}>
          <Play className="size-[18px]" aria-hidden />
          {isStarting ? 'Démarrage…' : 'Noter mes séries pendant le cours'}
        </Button>
      ) : null}
      {action}
      {!started && (confirmed || waiting) ? (
        <Button variant="ghost" className="text-destructive" onClick={() => setCancelling(true)}>
          {waiting ? 'Quitter la liste d’attente' : 'Annuler ma réservation'}
        </Button>
      ) : null}
      {cancelling ? (
        <CancelBookingSheet
          booking={booking}
          onClose={() => setCancelling(false)}
          onCancelled={() => {
            setCancelling(false)
            onCancelled()
          }}
        />
      ) : null}
    </div>
  )
}
