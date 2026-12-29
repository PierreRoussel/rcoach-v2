import { Link } from '@tanstack/react-router'
import { Check, HeartPulse, Hourglass, Merge, Radio } from 'lucide-react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'

import { CARD } from '@/components/group-class/class-ui'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { useAcknowledged } from '@/hooks/useAcknowledged'
import {
  useConfirmMyAttendance,
  useMergeGroupClassWorkout,
  useMyGroupClassBookings,
} from '@/hooks/useGroupClassBookings'
import { useNow } from '@/hooks/useNow'
import { canEnterLive, cancelledKey, changedKey, homeCards, type HomeCard } from '@/lib/group-class/booking'
import { describeClassError } from '@/lib/group-class/errors'
import { formatDay, formatTime, formatTimeRange } from '@/lib/group-class/format'
import { onlineLabel, slotDay } from '@/lib/group-class/labels'
import type { MyBooking } from '@/lib/group-class/types'

const onError = (error: unknown) => toast.error(describeClassError(error))
const withCoach = (booking: MyBooking) => (booking.coach_name ? `avec ${booking.coach_name}` : '')
const where = (booking: MyBooking) => (booking.online ? onlineLabel(booking) : booking.venue)
const join = (...parts: string[]) => parts.filter(Boolean).join(', ')

/** Cours du jour, changements et suites d'un cours. Rien quand il n'y a rien à dire. */
export function HomeClassCards() {
  const now = useNow()
  const { isAcknowledged, acknowledge } = useAcknowledged()
  const { data } = useMyGroupClassBookings()
  const cards = homeCards(data?.bookings ?? [], now, isAcknowledged)
  return cards.slice(0, 3).map((card, index) => (
    <ClassCard primary={index === 0} key={`${card.kind}-${card.booking.id}`} card={card} now={now} acknowledge={acknowledge} />
  ))
}

function Hero({
  eyebrow,
  title,
  text,
  children,
}: {
  eyebrow: string
  title: string
  text: ReactNode
  children: ReactNode
}) {
  return (
    <section className={CARD} aria-label={eyebrow}>
      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">{eyebrow}</p>
        <h2 className="text-2xl leading-[1.15] font-bold tracking-[-0.01em]">{title}</h2>
        <p className="text-sm text-text2">{text}</p>
      </div>
      {children}
    </section>
  )
}

type ActionVariant = 'pill' | 'tonal'

const BookingLink = ({
  booking,
  label,
  variant,
}: {
  booking: MyBooking
  label: string
  variant: ActionVariant
}) => (
  <Button variant={variant} asChild>
    <Link to="/app/cours/$sessionId" params={{ sessionId: booking.id }}>
      {label}
    </Link>
  </Button>
)

function ClassCard({
  card: { kind, booking },
  now,
  acknowledge,
  primary,
}: {
  /** Une seule action dorée parmi les cartes de cours. */
  primary: boolean
  card: HomeCard
  now: number
  acknowledge: (key: string) => void
}) {
  const attendance = useConfirmMyAttendance()
  const variant: ActionVariant = primary ? 'pill' : 'tonal'
  const merge = useMergeGroupClassWorkout()
  const hours = formatTimeRange(booking.starts_at, booking.ends_at, booking.time_zone)
  const day = formatDay(booking.starts_at, booking.time_zone)

  if (kind === 'today') {
    const confirmed = booking.my_status === 'confirmed'
    return (
      <Hero eyebrow="Cours du jour" title={booking.title} text={join(hours, where(booking), withCoach(booking))}>
        <Pill tone={confirmed ? 'secondary' : 'accent'} className="self-start">
          {confirmed ? <Check className="size-3.5" aria-hidden /> : <Hourglass className="size-3.5" aria-hidden />}
          {confirmed ? 'Place confirmée' : `Liste d’attente${booking.position ? `, rang ${booking.position}` : ''}`}
        </Pill>
        {confirmed && canEnterLive(booking, now) ? (
          <Button variant={variant} asChild>
            <Link to="/live/$sessionId" params={{ sessionId: booking.id }}>
              <Radio className="size-5" aria-hidden />
              Rejoindre le live
            </Link>
          </Button>
        ) : (
          <BookingLink variant={variant} booking={booking} label="Voir ma réservation" />
        )}
      </Hero>
    )
  }
  if (kind === 'changed') {
    return (
      <Hero
        eyebrow="Cours modifié"
        title={booking.title}
        text={`Maintenant : ${join(`${day}, ${hours}`, where(booking))}.`}
      >
        <BookingLink variant={variant} booking={booking} label="Voir le changement" />
        <Button variant="tonal" onClick={() => acknowledge(changedKey(booking))}>
          C’est noté
        </Button>
      </Hero>
    )
  }
  if (kind === 'cancelled') {
    return (
      <Hero
        eyebrow="Cours annulé"
        title={booking.title}
        text={`La séance du ${day} n’aura pas lieu.${booking.cancel_reason ? ` Motif : ${booking.cancel_reason}` : ''}`}
      >
        <BookingLink variant={variant} booking={booking} label="Voir le détail" />
        <Button variant="tonal" onClick={() => acknowledge(cancelledKey(booking))}>
          C’est noté
        </Button>
      </Hero>
    )
  }
  if (kind === 'question') {
    const sameDay = new Date(booking.starts_at).toDateString() === new Date(now).toDateString()
    return (
      <Hero
        eyebrow={sameDay ? 'Cours d’aujourd’hui' : 'Cours passé'}
        title="Tu y étais ?"
        text={`${join(booking.title, `${day} à ${formatTime(booking.starts_at, booking.time_zone)}`, withCoach(booking))}.${
          booking.history_opt_out ? '' : ' « Oui » ajoute la séance à ton historique.'
        }`}
      >
        <Button
          variant={variant}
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
      </Hero>
    )
  }
  if (kind === 'merge' && booking.merge_candidate) {
    const candidate = booking.merge_candidate
    const answer = (value: boolean) =>
      merge.mutate({ sessionId: booking.id, workoutId: candidate.id, merge: value }, { onError })
    return (
      <Hero
        eyebrow="Deux séances proches"
        title="Est-ce la même séance ?"
        text="Tu as noté une séance à la main le même jour."
      >
        {[
          { title: booking.title, text: join(booking.coach_name ? `Cours avec ${booking.coach_name}` : 'Cours', hours) },
          { title: candidate.title, text: 'Saisie manuelle' },
        ].map((item, index) => (
          <div key={index} className="rounded-[12px] bg-surface2 px-4 py-3">
            <p className="text-[15px] font-bold">{item.title}</p>
            <p className="text-[13px] text-text2">{item.text}</p>
          </div>
        ))}
        <Button variant={variant} disabled={merge.isPending} onClick={() => answer(true)}>
          <Merge className="size-5" aria-hidden />
          Fusionner
        </Button>
        <Button variant="tonal" disabled={merge.isPending} onClick={() => answer(false)}>
          Garder les deux
        </Button>
      </Hero>
    )
  }
  if (kind === 'added' && booking.workout) {
    return (
      <Hero
        eyebrow="Séance ajoutée"
        title="Ta séance est dans ton historique"
        text={join(booking.title, slotDay(booking, { year: false }).toLowerCase(), withCoach(booking))}
      >
        {booking.workout.has_heart_rate ? (
          <div className="flex items-center gap-3 rounded-[12px] bg-surface2 px-4 py-3">
            <HeartPulse className="size-5 shrink-0 text-accent-ui" aria-hidden />
            <p className="text-sm font-semibold">Ton cardio est arrivé. Compare-le à ta dernière venue.</p>
          </div>
        ) : null}
        <Button variant={variant} asChild>
          <Link to="/app/workouts/$workoutId" params={{ workoutId: booking.workout.id }} search={{ recap: 1 }}>
            Voir mon récap
          </Link>
        </Button>
      </Hero>
    )
  }
  return null
}
