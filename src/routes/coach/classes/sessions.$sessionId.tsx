import { createFileRoute, Link } from '@tanstack/react-router'
import { CalendarX, ClipboardCheck, Pencil, Radio, Share2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { CARD, Notice, SessionInfoRows } from '@/components/group-class/class-ui'
import {
  ClassesBack,
  CoachClassError,
  CoachClassLoading,
  CoachClassPage,
} from '@/components/group-class/coach/coach-page'
import { SegmentedChoice } from '@/components/group-class/SegmentedChoice'
import { CoachInviteButton } from '@/components/group-class/coach/CoachInviteButton'
import { OccupancyBar } from '@/components/group-class/coach/OccupancyBar'
import {
  FoldedPeople,
  PaidButton,
  PeopleList,
  PersonRow,
  RemoveButton,
  bookedNote,
  formerPaymentNote,
  leftNote,
  paymentNote,
} from '@/components/group-class/coach/people'
import { SessionCancelSheet } from '@/components/group-class/coach/SessionCancelSheet'
import { SessionEditSheet } from '@/components/group-class/coach/SessionEditSheet'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import {
  useCoachSession,
  useRemoveParticipant,
  useSetGroupClassPayment,
  useUnblockParticipant,
} from '@/hooks/useCoachGroupClasses'
import { useNow } from '@/hooks/useNow'
import { useShareClassLink } from '@/hooks/useShareClassLink'
import { checkInState, endOf, freeSeats, isPromotionFrozen, promotionLimitLabel, startOf } from '@/lib/group-class/booking'
import { describeCoachError } from '@/lib/group-class/errors'
import { formatDay } from '@/lib/group-class/format'
import { paymentSummary } from '@/lib/group-class/payment'
import { plural } from '@/lib/group-class/labels'
import type { Attendee, CoachSessionDetail } from '@/lib/group-class/types'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/coach/classes/sessions/$sessionId')({
  component: CoachSessionPage,
})

function CoachSessionPage() {
  const { sessionId } = Route.useParams()
  const query = useCoachSession(sessionId)
  if (query.data) {
    return query.data.status === 'cancelled' ? (
      <CancelledSession session={query.data} />
    ) : (
      <Session session={query.data} />
    )
  }
  if (query.error) return <CoachClassError error={query.error} onRetry={() => void query.refetch()} />
  return <CoachClassLoading label="Chargement de la séance" />
}

type Tab = 'booked' | 'waiting' | 'left'

function Session({ session }: { session: CoachSessionDetail }) {
  const now = useNow()
  const [tab, setTab] = useState<Tab>('booked')
  const [sheet, setSheet] = useState<'edit' | 'cancel' | null>(null)
  const share = useShareClassLink()
  const remove = useRemoveParticipant()
  const unblock = useUnblockParticipant()

  const payment = useSetGroupClassPayment()

  const booked = session.attendees.filter((item) => item.status === 'confirmed')
  const waiting = session.attendees
    .filter((item) => item.status === 'waitlisted')
    .sort((a, b) => (a.queued_at ?? '').localeCompare(b.queued_at ?? ''))
  const left = session.attendees.filter(
    (item) => item.status !== 'confirmed' && item.status !== 'waitlisted',
  )
  const started = now >= startOf(session)
  const over = now >= endOf(session)
  const attendanceOpen = checkInState(session, now) !== 'early'
  const live = session.live === true && !over && !session.live_ended_at
  const free = freeSeats(session)

  async function removePerson(person: Attendee) {
    const confirmed = await requestConfirm({
      title: `Retirer ${person.name} ?`,
      description:
        person.status === 'confirmed'
          ? 'Sa place est libérée et la personne est prévenue par email. Elle ne pourra plus réserver cette séance.'
          : 'La personne quitte la liste d’attente et est prévenue par email. Elle ne pourra plus réserver cette séance.',
      confirmLabel: 'Retirer',
      destructive: true,
    })
    if (!confirmed) return
    remove.mutate(person.booking_id, {
      onSuccess: () => toast.success(`${person.name} ne participe plus à cette séance.`),
      onError: (error) => toast.error(describeCoachError(error)),
    })
  }
  const removeButton = (person: Attendee) =>
    over ? null : (
      <RemoveButton name={person.name} disabled={remove.isPending} onClick={() => void removePerson(person)} />
    )

  const mainAction = live && attendanceOpen ? (
    <Button variant="pill" asChild className="md:w-auto md:px-6">
      <Link to="/live/$sessionId" params={{ sessionId: session.id }}>
        <Radio className="size-5" aria-hidden />
        {session.live_started_at ? 'Revenir au live' : 'Préparer le live'}
      </Link>
    </Button>
  ) : session.live && session.live_started_at ? (
    <Button variant="pill" asChild className="md:w-auto md:px-6">
      <Link to="/live/$sessionId" params={{ sessionId: session.id }}>
        <ClipboardCheck className="size-5" aria-hidden />
        Voir le bilan
      </Link>
    </Button>
  ) : attendanceOpen ? (
    <Button variant="pill" asChild className="md:w-auto md:px-6">
      <Link to="/coach/classes/sessions/$sessionId/attendance" params={{ sessionId: session.id }}>
        <ClipboardCheck className="size-5" aria-hidden />
        {over && booked.every((item) => item.attendance) ? 'Voir l’appel' : 'Faire l’appel'}
      </Link>
    </Button>
  ) : session.archived ? null : (
    <Button
      variant="pill"
      className="md:w-auto md:px-6"
      onClick={() => void share(session.title, session.share_token, session.id)}
    >
      <Share2 className="size-5" aria-hidden />
      Partager le lien
    </Button>
  )
  const classLink = (className?: string) => (
    <Button variant="tonal" asChild className={className}>
      <Link to="/coach/classes/$classId" params={{ classId: session.class_id }}>
        Fiche du cours
      </Link>
    </Button>
  )

  const panel = (id: Tab) => cn(CARD, 'gap-1.5', tab !== id && 'hidden lg:flex')
  const none = (text: string) => <p className="py-2 text-sm text-text2">{text}</p>

  return (
    <CoachClassPage
      back={<ClassesBack />}
      eyebrow={`Séance du ${formatDay(session.starts_at, session.time_zone, { year: false })}`}
      title={session.title}
      actions={
        <>
          {classLink()}
          {mainAction}
        </>
      }
      dock={mainAction}
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className={cn(CARD, 'lg:col-start-2')} aria-label="Informations de la séance">
          <SessionInfoRows
            session={session}
            online={session.online_url !== null}
            onlineNote={live ? 'Vos participants entrent 15 min avant.' : undefined}
          />
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                <span className="text-2xl font-bold tabular-nums">{session.confirmed}</span>
                <span className="text-sm text-text2"> / {plural(session.capacity, 'place')}</span>
              </p>
              <Pill tone={free === 0 ? 'secondary' : 'default'}>
                {free === 0
                  ? `Complet${session.waitlisted > 0 ? ` · ${session.waitlisted} en attente` : ''}`
                  : `${free} ${free > 1 ? 'places libres' : 'place libre'}`}
              </Pill>
            </div>
            <OccupancyBar taken={session.confirmed} seats={session.capacity} />
          </div>
          {started || session.archived ? null : (
            <CoachInviteButton session={session} title={session.title} token={session.share_token} />
          )}
          {over ? null : (
            <div className="grid auto-cols-fr grid-flow-col gap-2.5">
              {started ? null : (
                <Button variant="tonal" onClick={() => setSheet('edit')}>
                  <Pencil className="size-[18px]" aria-hidden />
                  Modifier
                </Button>
              )}
              <Button variant="tonal" className="text-destructive" onClick={() => setSheet('cancel')}>
                <CalendarX className="size-[18px]" aria-hidden />
                Annuler
              </Button>
            </div>
          )}
        </section>

        <div className="lg:hidden">
          <SegmentedChoice
            label="Participants"
            value={tab}
            options={[
              { value: 'booked', label: `Inscrits ${booked.length}` },
              { value: 'waiting', label: `Attente ${waiting.length}` },
              { value: 'left', label: `Retirés ${left.length}` },
            ]}
            onChange={setTab}
          />
        </div>

        <section className={cn(panel('booked'), 'lg:row-span-3 lg:row-start-1')}>
          <h2 className="text-base font-bold">
            Inscrits <span className="text-sm font-normal text-text2">{booked.length}</span>
          </h2>
          {session.payment_tracked && booked.length > 0 ? (
            <p className="text-[13px] text-text2">{paymentSummary(booked)}</p>
          ) : null}
          {booked.length > 0 ? (
            <PeopleList columns>
              {booked.map((person) => (
                <PersonRow
                  key={person.booking_id}
                  name={person.name}
                  guest={person.guest}
                  note={
                    <>
                      {session.payment_tracked ? <span className="block">{paymentNote(person)}</span> : null}
                      {bookedNote(person, session.time_zone)}
                    </>
                  }
                >
                  {session.payment_tracked ? (
                    <PaidButton
                      attendee={person}
                      disabled={payment.isPending && payment.variables.bookingId === person.booking_id}
                      onChange={(paid) =>
                        payment.mutate(
                          { bookingId: person.booking_id, paid },
                          { onError: (error) => toast.error(describeCoachError(error)) },
                        )
                      }
                    />
                  ) : null}
                  {removeButton(person)}
                </PersonRow>
              ))}
            </PeopleList>
          ) : (
            none(over ? 'Personne ne s’était inscrit.' : 'Personne pour l’instant. Partagez le lien du cours.')
          )}
        </section>

        <section className={cn(panel('waiting'), 'lg:col-start-2')}>
          <h2 className="text-base font-bold">
            En attente <span className="text-sm font-normal text-text2">{waiting.length}</span>
          </h2>
          {waiting.length > 0 ? (
            <PeopleList>
              {waiting.map((person, index) => (
                <PersonRow
                  key={person.booking_id}
                  name={person.name}
                  note={`Rang ${index + 1}, depuis ${formatDay(person.queued_at ?? person.booked_at, session.time_zone, { year: false })}`}
                >
                  {removeButton(person)}
                </PersonRow>
              ))}
            </PeopleList>
          ) : (
            none('Personne en attente.')
          )}
          {waiting.length > 0 && !started ? (
            <p className="text-[13px] text-text2">
              {isPromotionFrozen(session, now)
                ? 'Plus de promotion automatique : une place libérée va au premier qui la prend.'
                : `Promotion automatique jusqu’à ${promotionLimitLabel(session)}.`}
            </p>
          ) : null}
        </section>

        <section className={cn(panel('left'), 'lg:col-start-2')}>
          <h2 className="text-base font-bold">
            Annulés et retirés <span className="text-sm font-normal text-text2">{left.length}</span>
          </h2>
          {left.length > 0 ? (
            <PeopleList>
              {left.map((person) => (
                <PersonRow
                  key={person.booking_id}
                  name={person.name}
                  guest={person.guest}
                  note={`${leftNote(person, session.time_zone)} ${formerPaymentNote(person)}`.trim()}
                >
                  {person.blocked ? (
                    <Button
                      variant="tonal"
                      size="sm"
                      className="shrink-0"
                      aria-label={`Débloquer ${person.name}`}
                      disabled={unblock.isPending}
                      onClick={() =>
                        unblock.mutate(
                          { sessionId: session.id, bookingId: person.booking_id },
                          {
                            onSuccess: () => toast.success(`${person.name} peut de nouveau réserver vos cours.`),
                            onError: (error) => toast.error(describeCoachError(error)),
                          },
                        )
                      }
                    >
                      Débloquer
                    </Button>
                  ) : null}
                </PersonRow>
              ))}
            </PeopleList>
          ) : (
            none('Aucune annulation.')
          )}
        </section>
      </div>
      {classLink('bg-surface md:hidden')}
      {sheet === 'edit' ? <SessionEditSheet session={session} onClose={() => setSheet(null)} /> : null}
      {sheet === 'cancel' ? <SessionCancelSheet session={session} onClose={() => setSheet(null)} /> : null}
    </CoachClassPage>
  )
}

function CancelledSession({ session }: { session: CoachSessionDetail }) {
  const payment = useSetGroupClassPayment()
  const everyone = session.attendees.filter((item) => item.status === 'cancelled_by_coach')
  const toRefund = everyone.filter((item) => item.payment_status)
  // Les personnes à rembourser d'abord : la suite de la liste est repliée.
  const warned = [...toRefund, ...everyone.filter((item) => !item.payment_status)]
  const action = (
    <Button variant="pill" asChild className="md:w-auto md:px-6">
      <Link to="/coach/classes/$classId" params={{ classId: session.class_id }}>
        Voir les prochaines séances
      </Link>
    </Button>
  )
  return (
    <CoachClassPage
      back={<ClassesBack />}
      eyebrow="Séance annulée"
      title={session.title}
      actions={action}
      dock={action}
      className="max-w-[760px]"
    >
      <Notice tone="warning" icon={CalendarX} title="Séance annulée">
        {[
          session.cancel_reason ? `Motif : ${session.cancel_reason.replace(/[.\s]+$/, '')}.` : '',
          warned.length > 0
            ? `${plural(warned.length, 'personne')} ${warned.length > 1 ? 'prévenues' : 'prévenue'} par email.`
            : 'Personne n’était inscrit.',
        ]
          .filter(Boolean)
          .join(' ')}
      </Notice>
      <section className={CARD}>
        <SessionInfoRows session={session} online={session.online_url !== null} cancelled />
      </section>
      {toRefund.length > 0 ? (
        <Notice icon={Wallet} title={`${plural(toRefund.length, 'personne')} à rembourser`}>
          Le remboursement se fait hors de RCoach, avec votre outil de paiement.
        </Notice>
      ) : null}
      {warned.length > 0 ? (
        <section className={cn(CARD, 'gap-1.5')}>
          <h2 className="text-base font-bold">
            Personnes prévenues <span className="text-sm font-normal text-text2">{warned.length}</span>
          </h2>
          <FoldedPeople items={warned} moreLabel={`Voir les ${warned.length} personnes`}>
            {(person) => (
              <PersonRow
                key={person.booking_id}
                name={person.name}
                note={formerPaymentNote(person) || 'Annulée par le coach'}
              >
                {person.payment_status ? (
                  <Button
                    variant="tonal"
                    size="sm"
                    className="shrink-0"
                    aria-label={`${person.name} : remboursé`}
                    disabled={payment.isPending}
                    onClick={() =>
                      payment.mutate(
                        { bookingId: person.booking_id, paid: false },
                        { onError: (error) => toast.error(describeCoachError(error)) },
                      )
                    }
                  >
                    Remboursé
                  </Button>
                ) : null}
              </PersonRow>
            )}
          </FoldedPeople>
        </section>
      ) : null}
    </CoachClassPage>
  )
}
