import { Link } from '@tanstack/react-router'
import { AlertCircle, CalendarCheck, Check, CircleSlash, Hourglass, X } from 'lucide-react'
import { useState } from 'react'

import { AgendaButton } from '@/components/group-class/AgendaButton'
import { CARD, Notice, StatusHero } from '@/components/group-class/class-ui'
import { InviteButton } from '@/components/group-class/invite/InviteButton'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Pill } from '@/design-system'
import { useBookGroupClass } from '@/hooks/useGroupClassBookings'
import { freeSeats, isPromotionFrozen, promotionLimitLabel } from '@/lib/group-class/booking'
import { describeClassError } from '@/lib/group-class/errors'
import { formatTimeRange } from '@/lib/group-class/format'
import { onlineLabel, seatsLeft, slotDay } from '@/lib/group-class/labels'
import type { BookingResult, OpenGroupClass, PublicSession } from '@/lib/group-class/types'

const RESULT_LABELS: Record<BookingResult['status'], string> = {
  confirmed: 'Confirmée',
  waitlisted: 'En attente',
  full: 'Complet',
  removed: 'Impossible',
  session_cancelled: 'Annulée',
  session_started: 'Commencée',
}

type Batch = { results: BookingResult[]; sessions: PublicSession[] }

type BookingDoneProps = {
  token: string
  groupClass: OpenGroupClass
  session: PublicSession
  result: BookingResult
  historyOptOut: boolean
  returnTo: string
}

/** Après l'appui : la place ou le rang, l'agenda, puis les autres dates à cocher. */
export function BookingDone(props: BookingDoneProps) {
  const [batch, setBatch] = useState<Batch | null>(null)
  return batch ? <BatchDone {...props} batch={batch} /> : <FirstDone {...props} onBatch={setBatch} />
}

const CloseButton = () => (
  <Button variant="ghost" size="icon" className="self-end bg-surface" aria-label="Fermer" asChild>
    <Link to="/app/planning" search={{ filtre: 'cours' }}>
      <X className="size-5" aria-hidden />
    </Link>
  </Button>
)

const PlanningButton = () => (
  <Button variant="pill" asChild>
    <Link to="/app/planning" search={{ filtre: 'cours' }}>
      Voir mon planning
    </Link>
  </Button>
)

const hoursAndPlace = (session: PublicSession) =>
  [
    formatTimeRange(session.starts_at, session.ends_at, session.time_zone),
    session.online ? onlineLabel(session) : session.venue,
  ]
    .filter(Boolean)
    .join(', ')

function FirstDone({
  token,
  groupClass,
  session,
  result,
  historyOptOut,
  returnTo,
  onBatch,
}: BookingDoneProps & { onBatch: (batch: Batch) => void }) {
  const [now] = useState(() => Date.now())
  const [checked, setChecked] = useState<string[]>([])
  const book = useBookGroupClass()
  const waitlisted = result.status === 'waitlisted'
  const others = groupClass.sessions.filter(
    (item) =>
      item.id !== session.id &&
      !['confirmed', 'waitlisted', 'removed_by_coach'].includes(item.my_status ?? '') &&
      (freeSeats(item) > 0 || groupClass.waitlist_enabled),
  )

  function bookOthers() {
    const sessions = others.filter((item) => checked.includes(item.id))
    book.mutate(
      { token, sessionIds: sessions.map((item) => item.id), historyOptOut },
      { onSuccess: ({ results }) => onBatch({ results, sessions }) },
    )
  }

  const dock =
    checked.length > 0 ? (
      <Button variant="pill" disabled={book.isPending} onClick={bookOthers}>
        {book.isPending
          ? 'Réservation…'
          : checked.length > 1
            ? `Réserver ces ${checked.length} dates`
            : 'Réserver cette date'}
      </Button>
    ) : waitlisted ? (
      <Button variant="pill" asChild>
        <Link to="/app/cours/$sessionId" params={{ sessionId: session.id }}>
          Voir ma réservation
        </Link>
      </Button>
    ) : (
      <PlanningButton />
    )

  return (
    <PublicClassShell returnTo={returnTo} dock={dock}>
      <CloseButton />
      {waitlisted ? (
        <StatusHero icon={Hourglass} tone="neutral" title="Tu es en liste d’attente">
          {result.position ? `Rang ${result.position}. ` : ''}
          {isPromotionFrozen(session, now)
            ? 'Le cours approche : une place libérée va au premier qui la prend.'
            : `Si une place se libère avant ${promotionLimitLabel(session)}, elle est à toi et tu reçois un email.`}
        </StatusHero>
      ) : (
        <StatusHero icon={Check} title="Ta place est réservée">
          Un email avec le fichier agenda arrive.
        </StatusHero>
      )}
      <section className={CARD}>
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-accent-ui">
            <CalendarCheck className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 text-[13px] text-text2">
            <p className="text-[15px] font-bold text-foreground">{groupClass.title}</p>
            <p>{slotDay(session, { year: false })}</p>
            <p>
              {hoursAndPlace(session)}, avec {groupClass.coach_name}
            </p>
          </div>
        </div>
        {waitlisted ? null : (
          <>
            <AgendaButton sessions={[session]} title={groupClass.title} coachName={groupClass.coach_name} />
            <InviteButton
              invite={{
                title: groupClass.title,
                coachName: groupClass.coach_name,
                token,
                sessionId: session.id,
                from: 'participant',
                slot: session,
              }}
            />
          </>
        )}
      </section>
      {others.length > 0 ? (
        <section className="rounded-[20px] bg-surface px-5 pt-4 pb-1.5" aria-labelledby="other-dates">
          <h2 id="other-dates" className="text-base font-bold">
            Réserver aussi les prochaines dates
          </h2>
          <p className="pb-1.5 text-[13px] text-text2">Un seul email pour toutes les dates cochées.</p>
          <ul>
            {others.map((item) => {
              const free = freeSeats(item)
              const id = `date-${item.id}`
              return (
                <li key={item.id} className="border-t border-line first:border-t-0">
                  <label htmlFor={id} className="flex min-h-16 cursor-pointer items-center gap-3.5 py-2">
                    <Checkbox
                      id={id}
                      checked={checked.includes(item.id)}
                      onCheckedChange={(value) =>
                        setChecked((current) =>
                          value ? [...current, item.id] : current.filter((other) => other !== item.id),
                        )
                      }
                    />
                    <span>
                      <span className="block text-[15px] font-bold">{slotDay(item, { year: false })}</span>
                      <span className="block text-[13px] text-text2">
                        {free > 0 ? seatsLeft(free) : 'Complet, liste d’attente'}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
      {book.error ? (
        <Notice role="alert" tone="warning" icon={AlertCircle}>
          {describeClassError(book.error)}
        </Notice>
      ) : null}
    </PublicClassShell>
  )
}

function batchSummary(confirmed: number, waitlisted: number): { title: string; text: string } {
  if (confirmed > 1) return { title: `${confirmed} dates réservées`, text: 'Un seul email les regroupe toutes.' }
  if (confirmed === 1) return { title: 'Date réservée', text: 'Un email avec le fichier agenda arrive.' }
  if (waitlisted > 0) {
    return { title: 'Tu es en liste d’attente', text: 'Si une place se libère, tu reçois un email.' }
  }
  return { title: 'Aucune date réservée', text: 'Les places viennent de partir.' }
}

function BatchDone({ groupClass, returnTo, batch }: BookingDoneProps & { batch: Batch }) {
  const statusOf = (session: PublicSession) => batch.results.find((item) => item.session_id === session.id)
  const booked = batch.sessions.filter((session) => statusOf(session)?.status === 'confirmed')
  const waiting = batch.sessions.filter((session) => statusOf(session)?.status === 'waitlisted')
  const { title, text } = batchSummary(booked.length, waiting.length)
  return (
    <PublicClassShell returnTo={returnTo} dock={<PlanningButton />}>
      <CloseButton />
      <StatusHero
        icon={booked.length > 0 ? Check : waiting.length > 0 ? Hourglass : CircleSlash}
        tone={booked.length > 0 ? 'success' : 'neutral'}
        title={title}
      >
        {text}
      </StatusHero>
      <ul className="rounded-[20px] bg-surface px-5 py-1.5">
        {batch.sessions.map((session) => {
          const result = statusOf(session)
          const confirmed = result?.status === 'confirmed'
          return (
            <li
              key={session.id}
              className="flex min-h-16 items-center gap-3 border-t border-line py-2 first:border-t-0"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold">{slotDay(session, { year: false })}</p>
                <p className="text-[13px] text-text2">{hoursAndPlace(session)}</p>
              </div>
              {result ? (
                <Pill tone={confirmed ? 'secondary' : 'default'} className="shrink-0">
                  {confirmed ? <Check className="size-3.5" aria-hidden /> : null}
                  {result.status === 'waitlisted' && result.position
                    ? `Rang ${result.position}`
                    : RESULT_LABELS[result.status]}
                </Pill>
              ) : null}
            </li>
          )
        })}
      </ul>
      {booked.length > 0 ? (
        <AgendaButton
          sessions={booked}
          title={groupClass.title}
          coachName={groupClass.coach_name}
          className="bg-surface"
        />
      ) : null}
    </PublicClassShell>
  )
}
