import { Link } from '@tanstack/react-router'
import {
  AlertCircle,
  CalendarX,
  Check,
  ChevronRight,
  CircleCheck,
  History,
  Hourglass,
  Link2Off,
  Lock,
  UserMinus,
} from 'lucide-react'
import { useState } from 'react'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import {
  CARD,
  DeadEnd,
  LevelRow,
  Notice,
  PersonAvatar,
  PriceRow,
  SessionInfoRows,
} from '@/components/group-class/class-ui'
import { HistorySwitch } from '@/components/group-class/HistorySwitch'
import { BookingDone } from '@/components/group-class/public/BookingDone'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { GuestBookingSheet, GuestDone, type GuestBooked } from '@/components/group-class/public/GuestBooking'
import { SignUpSheet } from '@/components/group-class/public/SignUpSheet'
import { SeatsBox } from '@/components/group-class/SeatsBox'
import { Button } from '@/components/ui/button'
import { ListSkeleton, PageHeader, Pill } from '@/design-system'
import { useBookGroupClass, useMyGroupClassBookings, usePublicGroupClass } from '@/hooks/useGroupClassBookings'
import { useNow } from '@/hooks/useNow'
import { endOf, findOverlap, freeSeats, startOf } from '@/lib/group-class/booking'
import { GroupClassError, describeClassError } from '@/lib/group-class/errors'
import { formatDay, formatDayShort, formatTimeRange } from '@/lib/group-class/format'
import { formatDuration, placeLine, plural, seatsLeft, slotDay, slotHours } from '@/lib/group-class/labels'
import { readGuestToken } from '@/lib/group-class/live/guest-link'
import { requestReminderPermission } from '@/lib/group-class/reminders'
import type { BookingResult, OpenGroupClass, PublicSession } from '@/lib/group-class/types'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { PageMeta } from '@/lib/seo/PageMeta'

export function PublicClassPage({
  token,
  sessionId,
  returning,
}: {
  token: string
  sessionId: string | null
  /** Retour après inscription : il reste à confirmer. */
  returning: boolean
}) {
  const { isAuthenticated } = useAuth()
  const query = usePublicGroupClass(token, sessionId)
  const data = query.data
  const path = `/cours/${token}`
  const returnTo = sessionId ? `${path}?seance=${sessionId}` : path
  const meta = (
    <PageMeta
      noIndex
      path={path}
      title={data ? `${data.title} avec ${data.coach_name}` : 'Cours collectif'}
      description={
        data
          ? `Réserve ta place pour ${data.title}, avec ${data.coach_name}.`
          : 'Réserve ta place pour un cours collectif.'
      }
    />
  )

  if (data && !data.restricted) {
    return (
      <>
        {meta}
        <OpenClassPage
          key={sessionId}
          token={token}
          groupClass={data}
          returning={returning && isAuthenticated}
        />
      </>
    )
  }

  if (data?.restricted) {
    return (
      <PublicClassShell
        returnTo={returnTo}
        dock={
          isAuthenticated ? (
            <OpenAppButton />
          ) : (
            <Button variant="pill" asChild>
              <Link to="/auth/login" search={{ returnTo }}>
                Se connecter
              </Link>
            </Button>
          )
        }
      >
        {meta}
        <DeadEnd icon={Lock} eyebrow={`Cours de ${data.coach_name}`} title={data.title}>
          <span className="font-bold text-foreground">Réservé aux clients de {data.coach_name}</span>
          <br />
          Si {data.coach_name} te suit déjà, connecte-toi avec le compte lié à ton suivi.
        </DeadEnd>
      </PublicClassShell>
    )
  }

  if (query.error instanceof GroupClassError && query.error.code !== 'not_deployed') {
    return (
      <PublicClassShell returnTo={returnTo} dock={<OpenAppButton />}>
        {meta}
        <DeadEnd icon={Link2Off} title="Ce lien n’est plus valable">
          Le coach a changé le lien ou archivé ce cours. Demande-lui le nouveau lien.
        </DeadEnd>
      </PublicClassShell>
    )
  }

  return (
    <PublicClassShell
      returnTo={returnTo}
      dock={
        query.error ? (
          <Button variant="pill" onClick={() => void query.refetch()}>
            Réessayer
          </Button>
        ) : null
      }
    >
      {meta}
      {query.error ? (
        <DeadEnd icon={AlertCircle} title="Le cours ne s’affiche pas">
          {describeClassError(query.error)}
        </DeadEnd>
      ) : (
        <ListSkeleton rows={4} label="Chargement du cours" />
      )}
    </PublicClassShell>
  )
}

const OpenAppButton = () => (
  <Button variant="pill" asChild>
    <Link to="/app">Ouvrir RCoach</Link>
  </Button>
)

function OpenClassPage({
  token,
  groupClass,
  returning,
}: {
  token: string
  groupClass: OpenGroupClass
  returning: boolean
}) {
  const { isAuthenticated } = useAuth()
  const now = useNow(30_000)
  const [optOut, setOptOut] = useState(false)
  const [sheet, setSheet] = useState<'sign-up' | 'guest' | 'conflict' | null>(null)
  const [guestDone, setGuestDone] = useState<GuestBooked | null>(null)
  const [done, setDone] = useState<{ session: PublicSession; result: BookingResult } | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const bookings = useMyGroupClassBookings()
  const book = useBookGroupClass()

  const { requested, sessions } = groupClass
  const upcoming = sessions.filter((session) => startOf(session) > now)
  const requestedClosed =
    requested !== null && (requested.status === 'cancelled' || startOf(requested) <= now)
  // Date du lien passée ou annulée : on propose la prochaine à sa place.
  const session = requested && !requestedClosed ? requested : (upcoming[0] ?? null)
  const returnTo = session ? `/cours/${token}?seance=${session.id}&confirmer=1` : `/cours/${token}`

  if (done) {
    return (
      <BookingDone
        token={token}
        groupClass={groupClass}
        session={done.session}
        result={done.result}
        historyOptOut={optOut}
        returnTo={returnTo}
      />
    )
  }

  if (guestDone) return <GuestDone groupClass={groupClass} booked={guestDone} returnTo={returnTo} />

  const closedNotice = requestedClosed ? (
    requested.status === 'cancelled' ? (
      <Notice
        tone="warning"
        icon={CalendarX}
        title={`La séance du ${formatDay(requested.starts_at, requested.time_zone)} est annulée.`}
      >
        {requested.cancel_reason
          ? `Motif donné par ${groupClass.coach_name} : ${requested.cancel_reason}`
          : null}
      </Notice>
    ) : (
      <Notice
        icon={History}
        title={`La séance du ${formatDay(requested.starts_at, requested.time_zone)} ${
          endOf(requested) > now ? 'a commencé' : 'est passée'
        }.`}
      />
    )
  ) : null

  const intro = (
    <>
      <PageHeader eyebrow="Cours collectif" title={groupClass.title} description={groupClass.description || undefined} />
      <div className="flex items-center gap-3">
        <PersonAvatar name={groupClass.coach_name} />
        <div>
          <p className="text-[15px] font-bold">Avec {groupClass.coach_name}</p>
          <p className="text-[13px] text-text2">Coach sur RCoach</p>
        </div>
      </div>
    </>
  )

  if (!session) {
    return (
      <PublicClassShell returnTo={returnTo} dock={<OpenAppButton />}>
        {closedNotice}
        {intro}
        <section className={CARD}>
          <h2 className="text-base font-bold">Aucune date à venir</h2>
          <p className="text-[15px] text-text2">
            {groupClass.coach_name} n’a pas encore ouvert d’autre séance. Garde ce lien, les prochaines dates
            apparaîtront ici.
          </p>
        </section>
      </PublicClassShell>
    )
  }

  const free = freeSeats(session)
  const status = session.my_status
  const booked = status === 'confirmed'
  const waiting = status === 'waitlisted'
  const removed = status === 'removed_by_coach'
  const nextDates = upcoming.filter((item) => item.id !== session.id)
  const canBook = !booked && !removed && (free > 0 || (!waiting && groupClass.waitlist_enabled))
  // Live ouvert aux personnes sans compte. La liste d'attente, elle, demande un compte.
  const guest = !isAuthenticated && session.live === true && groupClass.guest_allowed === true && free > 0
  const guestBooked = !isAuthenticated && readGuestToken(session.id) !== null
  const overlap = findOverlap(bookings.data?.bookings ?? [], session)
  const failure = refusal ?? (book.error ? describeClassError(book.error) : null)

  function confirm(target: PublicSession) {
    setSheet(null)
    setRefusal(null)
    book.mutate(
      { token, sessionIds: [target.id], historyOptOut: optOut },
      {
        onSuccess: ({ results: [result] }) => {
          if (result?.status === 'confirmed' || result?.status === 'waitlisted') {
            setDone({ session: target, result })
            window.scrollTo({ top: 0 })
            void requestReminderPermission().catch(() => undefined)
          } else if (result) {
            setRefusal(REFUSALS[result.status])
          }
        },
      },
    )
  }

  function press() {
    if (!isAuthenticated) setSheet(guest ? 'guest' : 'sign-up')
    else if (overlap) setSheet('conflict')
    else confirm(session!)
  }

  const bookLabel = book.isPending
    ? 'Réservation…'
    : waiting
      ? 'Prendre la place'
      : free === 0
        ? 'Rejoindre la liste d’attente'
        : returning
          ? 'Confirmer ma place'
          : requestedClosed
            ? `Réserver le ${formatDayShort(session.starts_at, session.time_zone)}`
            : 'Réserver ma place'

  const dock = groupClass.is_coach ? (
    <>
      <Button variant="pill" asChild>
        <Link to="/coach/classes/sessions/$sessionId" params={{ sessionId: session.id }}>
          Gérer
        </Link>
      </Button>
      <p className="text-center text-[13px] text-text2">
        C’est votre cours : vous ne pouvez pas y réserver une place.
      </p>
    </>
  ) : guestBooked ? (
    <Button variant="pill" asChild>
      <Link to="/live/$sessionId" params={{ sessionId: session.id }}>
        Voir ma réservation
      </Link>
    </Button>
  ) : canBook ? (
    <>
      <Button variant="pill" disabled={book.isPending} onClick={press}>
        {bookLabel}
      </Button>
      {guest ? <p className="text-center text-[13px] text-text2">Sans compte à créer.</p> : null}
      {free === 0 ? (
        <p className="text-center text-[13px] text-text2">
          Si une place se libère, elle est à toi et tu reçois un email.
        </p>
      ) : null}
    </>
  ) : booked || waiting ? (
    <Button variant="pill" asChild>
      <Link to="/app/cours/$sessionId" params={{ sessionId: session.id }}>
        Voir ma réservation
      </Link>
    </Button>
  ) : null

  return (
    <PublicClassShell returnTo={returnTo} dock={dock}>
      {closedNotice}
      {returning && canBook ? (
        <Notice tone="success" icon={CircleCheck}>
          Ton compte est prêt. Il reste à confirmer ta place.
        </Notice>
      ) : null}
      {removed ? (
        <Notice icon={UserMinus} title="Tu ne peux pas réserver cette séance.">
          {groupClass.coach_name} a retiré ta réservation. Contacte ton coach si c’est une erreur.
        </Notice>
      ) : null}
      {booked || waiting ? (
        <Pill tone={booked ? 'secondary' : 'accent'} className="self-start">
          {booked ? <Check className="size-3.5" aria-hidden /> : <Hourglass className="size-3.5" aria-hidden />}
          {booked ? 'Place confirmée' : 'Liste d’attente'}
        </Pill>
      ) : null}
      {intro}
      {requestedClosed ? (
        <section className={CARD}>
          <p className="text-xs font-bold tracking-[0.12em] text-brand-accent uppercase">Prochaine date ouverte</p>
          <h2 className="text-xl leading-tight font-bold">{slotDay(session)}</h2>
          <p className="text-[15px] text-text2">
            {slotHours(session)}
            <br />
            {session.live ? 'En direct dans RCoach' : session.online ? 'En visio' : placeLine(session)}
          </p>
          <SeatsBox session={session} waitlist={groupClass.waitlist_enabled} />
        </section>
      ) : (
        <section className={CARD} aria-label="Informations du cours">
          <SessionInfoRows
            session={session}
            online={session.online}
            onlineNote={
              session.live
                ? 'Dans ton navigateur, rien à installer.'
                : 'Le lien apparaît dans RCoach une fois ta place confirmée.'
            }
          />
          <LevelRow level={groupClass.level} />
          <PriceRow
            price={groupClass.price_label}
            session={session}
            direct={groupClass.payment_direct}
            required={groupClass.payment_required}
          />
          <SeatsBox session={session} waitlist={groupClass.waitlist_enabled} />
        </section>
      )}
      {canBook && !groupClass.is_coach && !guest && !guestBooked ? (
        <section className={CARD}>
          <HistorySwitch id="book-history" optOut={optOut} onChange={setOptOut} />
        </section>
      ) : null}
      {nextDates.length > 0 ? <NextDates token={token} sessions={nextDates} /> : null}
      {failure ? (
        <Notice role="alert" tone="warning" icon={AlertCircle}>
          {failure}
        </Notice>
      ) : null}
      {sheet === 'guest' ? (
        <GuestBookingSheet
          token={token}
          session={session}
          coachName={groupClass.coach_name}
          onAccount={() => setSheet('sign-up')}
          onClose={() => setSheet(null)}
          onBooked={(booked) => {
            setSheet(null)
            setGuestDone(booked)
            window.scrollTo({ top: 0 })
          }}
        />
      ) : null}
      {sheet === 'sign-up' ? (
        <SignUpSheet session={session} returnTo={returnTo} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'conflict' && overlap ? (
        <ClassSheet
          open
          onOpenChange={(open) => !open && setSheet(null)}
          title="Tu as déjà un cours à cette heure"
          description={`Les deux séances se chevauchent de ${formatDuration(overlap.minutes)}. Tu peux garder les deux réservations.`}
        >
          <div className="rounded-[12px] bg-surface2 px-4 py-3">
            <p className="text-[15px] font-bold">{overlap.booking.title}</p>
            <p className="text-[13px] text-text2">
              {slotDay(overlap.booking, { year: false })},{' '}
              {formatTimeRange(overlap.booking.starts_at, overlap.booking.ends_at, overlap.booking.time_zone)}
              {overlap.booking.coach_name ? `, avec ${overlap.booking.coach_name}` : ''}
            </p>
          </div>
          <Button variant="pill" onClick={() => confirm(session)}>
            Réserver quand même
          </Button>
          <Button variant="tonal" onClick={() => setSheet(null)}>
            Choisir une autre date
          </Button>
        </ClassSheet>
      ) : null}
    </PublicClassShell>
  )
}

const REFUSALS: Record<Exclude<BookingResult['status'], 'confirmed' | 'waitlisted'>, string> = {
  full: 'La dernière place vient de partir. Choisis une autre date.',
  removed: 'Le coach a retiré ta réservation : tu ne peux plus réserver cette séance.',
  session_cancelled: 'Cette séance vient d’être annulée.',
  session_started: 'Le cours a commencé, il n’est plus possible de réserver.',
}

function NextDates({ token, sessions }: { token: string; sessions: PublicSession[] }) {
  const [all, setAll] = useState(false)
  const visible = all ? sessions : sessions.slice(0, 3)
  return (
    <section className="rounded-[20px] bg-surface px-5 pt-4 pb-1.5" aria-labelledby="next-dates">
      <h2 id="next-dates" className="text-base font-bold">
        Prochaines dates
      </h2>
      <ul>
        {visible.map((session) => {
          const free = freeSeats(session)
          return (
            <li key={session.id} className="border-t border-line first:border-t-0">
              <Link
                to="/cours/$token"
                params={{ token }}
                search={{ seance: session.id }}
                className="flex min-h-16 items-center gap-3 py-2 outline-none focus-visible:outline-3 focus-visible:outline-focus"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">{slotDay(session, { year: false })}</span>
                  <span className="block text-[13px] text-text2">
                    {session.my_status === 'confirmed'
                      ? 'Ta place est confirmée'
                      : session.my_status === 'waitlisted'
                        ? 'Tu es en liste d’attente'
                        : free > 0
                          ? seatsLeft(free)
                          : 'Complet'}
                  </span>
                </span>
                <ChevronRight className="size-[18px] shrink-0 text-text2" aria-hidden />
              </Link>
            </li>
          )
        })}
      </ul>
      {!all && sessions.length > visible.length ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-12 text-sm font-bold text-brand-accent outline-none focus-visible:outline-3 focus-visible:outline-focus"
        >
          Voir {plural(sessions.length - visible.length, 'autre date', 'autres dates')}
        </button>
      ) : null}
    </section>
  )
}
