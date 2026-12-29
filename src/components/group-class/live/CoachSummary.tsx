import { Link } from '@tanstack/react-router'
import { Check, CircleHelp, Clock, UserCheck, Users, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { CARD } from '@/components/group-class/class-ui'
import { FoldedPeople, PaidButton, PeopleList, PersonRow, paymentNote } from '@/components/group-class/coach/people'
import { CoachLiveShell } from '@/components/group-class/live/CoachLiveShell'
import { Button } from '@/components/ui/button'
import { ListSkeleton, Pill, QueryErrorState, StatCard } from '@/design-system'
import { useCoachSession, useSetAttendance, useSetGroupClassPayment } from '@/hooks/useCoachGroupClasses'
import type { LiveSnapshot } from '@/hooks/useLiveRoom'
import { describeCoachError } from '@/lib/group-class/errors'
import { plural } from '@/lib/group-class/labels'
import { liveMinutes } from '@/lib/group-class/live/summary'
import type { Attendance, Attendee } from '@/lib/group-class/types'
import { cn } from '@/lib/utils'

/** Après le cours : présences déjà notées, celles à trancher, et les paiements qui restent. */
export function CoachSummary({ state }: { state: LiveSnapshot }) {
  const { session } = state
  const query = useCoachSession(session.id)
  const attendance = useSetAttendance(session.id)
  const payment = useSetGroupClassPayment()
  /** Payés ici : la ligne reste, pour corriger un appui de trop. */
  const [justPaid, setJustPaid] = useState<string[]>([])

  const action = (
    <Button variant="pill" asChild className="md:w-auto md:px-6">
      <Link to="/coach/classes">Voir mes prochains cours</Link>
    </Button>
  )
  const total = liveMinutes(state)
  const attendees = (query.data?.attendees ?? []).filter((item) => item.status === 'confirmed')
  const present = attendees.filter((item) => item.attendance === 'present')
  const pending = attendees.filter((item) => item.attendance === null)
  const unpaid = query.data?.payment_tracked
    ? attendees.filter((item) => item.payment_status !== 'paid' || justPaid.includes(item.booking_id))
    : []
  const paid = attendees.filter((item) => item.payment_status === 'paid').length
  const minutesOf = (item: Attendee) => Math.round((item.live_seconds ?? 0) / 60)

  const mark = (item: Attendee, value: Attendance) =>
    attendance.mutate(
      { bookingIds: [item.booking_id], attendance: value },
      { onError: (error) => toast.error(describeCoachError(error)) },
    )
  const guestPill = (item: Attendee) => (item.guest ? 'Invité. ' : '')

  return (
    <CoachLiveShell
      sessionId={session.id}
      eyebrow={state.started_at ? 'Cours terminé' : 'Live fermé'}
      title={session.title}
      description={
        state.started_at
          ? 'Les présences sont notées. La séance rejoint l’historique de ceux qui ont un compte.'
          : 'Ce cours n’a pas été démarré : aucune présence n’est notée.'
      }
      action={action}
    >
      {query.error && !query.data ? (
        <QueryErrorState
          error={query.error}
          onRetry={() => void query.refetch()}
          fallbackMessage={describeCoachError(query.error)}
        />
      ) : !query.data ? (
        <ListSkeleton rows={4} label="Chargement du bilan" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              icon={<UserCheck className="size-4" aria-hidden />}
              value={String(present.length)}
              label={present.length > 1 ? 'Présents' : 'Présent'}
            />
            <StatCard icon={<CircleHelp className="size-4" aria-hidden />} value={String(pending.length)} label="À confirmer" />
            <StatCard icon={<Clock className="size-4" aria-hidden />} value={`${total}\u00a0min`} label="Durée du live" />
            <StatCard
              icon={<Users className="size-4" aria-hidden />}
              value={String(attendees.filter((item) => item.guest).length)}
              label="Sans compte"
            />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4 lg:order-2">
              {pending.length > 0 ? (
                <section className={cn(CARD, 'gap-1.5')}>
                  <h2 className="text-base font-bold">
                    À confirmer <span className="text-sm font-normal text-text2">{pending.length}</span>
                  </h2>
                  <PeopleList>
                    {pending.map((item) => (
                      <PersonRow
                        key={item.booking_id}
                        name={item.name}
                        note={`${guestPill(item)}${total > 0 ? `${plural(minutesOf(item), 'min', 'min')} sur ${total}` : 'Durée inconnue'}`}
                      >
                        <div className="flex shrink-0 gap-2">
                          {(['present', 'absent'] as const).map((value) => (
                            <Button
                              key={value}
                              variant="tonal"
                              size="icon"
                              className="size-12 rounded-2xl bg-surface2"
                              aria-label={`${item.name} : ${value === 'present' ? 'présent' : 'absent'}`}
                              disabled={attendance.isPending}
                              onClick={() => mark(item, value)}
                            >
                              {value === 'present' ? (
                                <Check className="size-5" aria-hidden />
                              ) : (
                                <X className="size-5" aria-hidden />
                              )}
                            </Button>
                          ))}
                        </div>
                      </PersonRow>
                    ))}
                  </PeopleList>
                </section>
              ) : null}
              {unpaid.length > 0 ? (
                <section className={cn(CARD, 'gap-1.5')}>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-base font-bold">Paiements</h2>
                    <span className="text-[13px] text-text2">
                      {paid} {paid > 1 ? 'payés' : 'payé'} sur {attendees.length}
                    </span>
                  </div>
                  <PeopleList>
                    {unpaid.map((item) => (
                      <PersonRow
                        key={item.booking_id}
                        name={item.name}
                        note={
                          <>
                            {guestPill(item)}
                            {paymentNote(item)}
                          </>
                        }
                      >
                        <PaidButton
                          attendee={item}
                          disabled={payment.isPending}
                          onChange={(value) => {
                            setJustPaid((current) => [...current, item.booking_id])
                            payment.mutate(
                              { bookingId: item.booking_id, paid: value },
                              { onError: (error) => toast.error(describeCoachError(error)) },
                            )
                          }}
                        />
                      </PersonRow>
                    ))}
                  </PeopleList>
                </section>
              ) : null}
            </div>
            <section className={cn(CARD, 'gap-1.5')}>
              <h2 className="text-base font-bold">
                Présents <span className="text-sm font-normal text-text2">{present.length}</span>
              </h2>
              {present.length > 0 ? (
                <FoldedPeople items={present} limit={8} moreLabel={`Voir les ${present.length} personnes`}>
                  {(item) => (
                    <PersonRow
                      key={item.booking_id}
                      name={item.name}
                      note={`${guestPill(item)}${item.live_seconds ? plural(minutesOf(item), 'min', 'min') : ''}`}
                    >
                      <Pill tone="secondary">
                        <Check className="size-3.5" aria-hidden />
                        Présent
                      </Pill>
                    </PersonRow>
                  )}
                </FoldedPeople>
              ) : (
                <p className="py-2 text-sm text-text2">Personne pour l’instant.</p>
              )}
              <Button variant="tonal" asChild>
                <Link to="/coach/classes/sessions/$sessionId/attendance" params={{ sessionId: session.id }}>
                  Corriger l’appel
                </Link>
              </Button>
            </section>
          </div>
        </>
      )}
    </CoachLiveShell>
  )
}
