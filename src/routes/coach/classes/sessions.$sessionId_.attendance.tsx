import { createFileRoute, Link } from '@tanstack/react-router'
import { AlertCircle, Check, CircleCheck, Clock, Lock, QrCode, RefreshCw, WifiOff, X } from 'lucide-react'
import { useState } from 'react'

import { BackLink, Notice } from '@/components/group-class/class-ui'
import { CheckInQr } from '@/components/group-class/coach/CheckInQr'
import { CoachClassError, CoachClassLoading, CoachClassPage } from '@/components/group-class/coach/coach-page'
import { PeopleList, PersonRow } from '@/components/group-class/coach/people'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { useAttendanceMarks } from '@/hooks/useAttendanceMarks'
import { useCoachSession } from '@/hooks/useCoachGroupClasses'
import { useNow } from '@/hooks/useNow'
import { ATTENDANCE_CLOSES_MS, CHECK_IN_OPENS_MS, checkInState, endOf, startOf } from '@/lib/group-class/booking'
import { GroupClassError, describeCoachError } from '@/lib/group-class/errors'
import { formatDay, formatTime } from '@/lib/group-class/format'
import { slotDay, slotHours } from '@/lib/group-class/labels'
import type { Attendee, CoachSessionDetail } from '@/lib/group-class/types'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/coach/classes/sessions/$sessionId_/attendance')({
  component: AttendancePage,
})

function AttendancePage() {
  const { sessionId } = Route.useParams()
  const query = useCoachSession(sessionId, { live: true })
  if (query.data) return <Attendance session={query.data} />
  if (query.error) return <CoachClassError error={query.error} onRetry={() => void query.refetch()} />
  return <CoachClassLoading label="Chargement de l’appel" />
}

function Attendance({ session }: { session: CoachSessionDetail }) {
  const now = useNow(30_000)
  const [qrOpen, setQrOpen] = useState(false)
  const attendees = session.attendees
    .filter((attendee) => attendee.status === 'confirmed')
    // Les arrivées par QR d'abord : ce sont elles que le coach vérifie.
    .sort((a, b) => Number(b.attendance_source === 'qr') - Number(a.attendance_source === 'qr'))
  const marks = useAttendanceMarks(session.id, attendees)

  const cancelled = session.status === 'cancelled'
  const state = checkInState(session, now)
  const editable = state === 'open' && !cancelled
  const closesAt = new Date(endOf(session) + ATTENDANCE_CLOSES_MS).toISOString()
  const closeLabel = `${formatDay(closesAt, session.time_zone, { year: false })} à ${formatTime(closesAt, session.time_zone)}`
  const done = marks.pending === 0 && attendees.length > 0
  const total = Math.max(1, attendees.length)
  const refused = marks.error instanceof GroupClassError

  const action = !editable ? (
    <Button variant="pill" asChild className="md:w-auto md:px-6">
      <Link to="/coach/classes/$classId" params={{ classId: session.class_id }}>
        Voir la fiche du cours
      </Link>
    </Button>
  ) : marks.unsaved > 0 ? (
    <Button variant="pill" onClick={marks.retry} className="md:w-auto md:px-6">
      <RefreshCw className="size-5" aria-hidden />
      Réessayer
    </Button>
  ) : done || attendees.length === 0 ? (
    <Button variant="pill" asChild className="md:w-auto md:px-6">
      <Link to="/coach/classes/$classId" params={{ classId: session.class_id }}>
        Voir la fiche du cours
      </Link>
    </Button>
  ) : (
    <Button variant="pill" onClick={marks.markPendingPresent} className="md:w-auto md:px-6">
      <Check className="size-5" aria-hidden />
      {marks.pending === attendees.length
        ? 'Tous présents'
        : marks.pending > 1
          ? `Marquer les ${marks.pending} restants présents`
          : 'Marquer le dernier présent'}
    </Button>
  )
  const qrVisible = !cancelled && !session.live && now <= endOf(session)
  const qrButton = (className?: string) =>
    qrVisible ? (
      <Button variant="ghost" size="sm" className={cn('bg-surface', className)} onClick={() => setQrOpen(true)}>
        <QrCode className="size-[18px]" aria-hidden />
        QR code
      </Button>
    ) : null

  return (
    <CoachClassPage
      back={
        <div className="flex items-center justify-between gap-3">
          <BackLink to="/coach/classes/sessions/$sessionId" params={{ sessionId: session.id }} label="Séance" />
          {qrButton('md:hidden')}
        </div>
      }
      eyebrow="Appel"
      title={session.title}
      documentTitle={`Appel, ${session.title}`}
      description={`${slotDay(session, { year: false })}, ${slotHours(session, { duration: false })}`}
      actions={
        <>
          {qrButton('h-12')}
          {action}
        </>
      }
      dock={action}
    >
      {cancelled ? (
        <Notice tone="warning" icon={X} title="Cette séance est annulée.">
          Il n’y a pas d’appel à faire.
        </Notice>
      ) : marks.unsaved > 0 ? (
        <Notice
          role="alert"
          tone="warning"
          icon={refused ? AlertCircle : WifiOff}
          title={`${refused ? '' : 'Hors ligne : '}${marks.unsaved > 1 ? `${marks.unsaved} gestes non enregistrés` : '1 geste non enregistré'}`}
        >
          {refused
            ? describeCoachError(marks.error)
            : 'Ils restent affichés ici. Réessayez dès que le réseau revient.'}
        </Notice>
      ) : state === 'early' ? (
        <Notice icon={Clock}>
          L’appel ouvre à {formatTime(new Date(startOf(session) - CHECK_IN_OPENS_MS).toISOString(), session.time_zone)},
          30 min avant le cours.
        </Notice>
      ) : state === 'closed' ? (
        <Notice icon={Lock} title={`L’appel est clos depuis le ${closeLabel}.`}>
          Il restait modifiable 48 h après la fin du cours.
        </Notice>
      ) : done ? (
        <Notice tone="success" icon={CircleCheck} title="Appel terminé.">
          La séance rejoint l’historique des présents à la fin du cours. Vous pouvez corriger jusqu’au {closeLabel}.
        </Notice>
      ) : null}

      {attendees.length > 0 ? (
        <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-4" aria-label="Bilan de l’appel">
          <dl className="grid grid-cols-3 text-center">
            {[
              [marks.present, marks.present > 1 ? 'présents' : 'présent'],
              [marks.absent, marks.absent > 1 ? 'absents' : 'absent'],
              [marks.pending, 'à confirmer'],
            ].map(([value, label], index) => (
              <div key={index} className="flex flex-col-reverse">
                <dt className="text-[13px] text-text2">{label}</dt>
                <dd className="text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div
            role="img"
            aria-label={`${marks.present + marks.absent} réponses sur ${attendees.length}`}
            className="flex h-2 overflow-hidden rounded-full bg-surface2"
          >
            <span className="bg-sage" style={{ width: `${(marks.present / total) * 100}%` }} />
            <span className="bg-foreground" style={{ width: `${(marks.absent / total) * 100}%` }} />
          </div>
        </section>
      ) : (
        <p className="rounded-[20px] bg-surface p-5 text-[15px] text-text2">
          {session.live
            ? 'Personne n’est inscrit.'
            : 'Personne n’est inscrit. Affichez le QR code pour les personnes venues sans réserver.'}
        </p>
      )}

      {attendees.length > 0 ? (
        <section className="rounded-[20px] bg-surface px-5 py-1.5" aria-label="Inscrits">
          <PeopleList columns>
            {marks.rows.map(({ attendee, attendance, unsaved }) => {
              const note = unsaved ? (
                <span className="font-semibold text-flame">Non enregistré</span>
              ) : attendance === 'present' ? (
                attendee.attendance_source === 'qr' ? 'Arrivée par QR' : `Présent${liveNote(attendee)}`
              ) : attendance === 'absent' ? (
                'Absent'
              ) : (
                `À confirmer${liveNote(attendee)}`
              )
              return (
                <PersonRow key={attendee.booking_id} name={attendee.name} guest={attendee.guest} note={note}>
                  {editable ? (
                    <div className="flex shrink-0 gap-2">
                      <MarkButton
                        label={`${attendee.name} : présent`}
                        pressed={attendance === 'present'}
                        kind="present"
                        onClick={() =>
                          marks.mark(attendee.booking_id, attendance === 'present' ? null : 'present')
                        }
                      />
                      <MarkButton
                        label={`${attendee.name} : absent`}
                        pressed={attendance === 'absent'}
                        kind="absent"
                        onClick={() => marks.mark(attendee.booking_id, attendance === 'absent' ? null : 'absent')}
                      />
                    </div>
                  ) : attendance ? (
                    <Pill tone={attendance === 'present' ? 'secondary' : 'default'}>
                      {attendance === 'present' ? 'Présent' : 'Absent'}
                    </Pill>
                  ) : null}
                </PersonRow>
              )
            })}
          </PeopleList>
        </section>
      ) : null}
      {qrOpen ? <CheckInQr session={session} onClose={() => setQrOpen(false)} /> : null}
    </CoachClassPage>
  )
}

/** Temps passé dans le live, quand il y en a un. */
const liveNote = ({ live_seconds }: Attendee) =>
  live_seconds ? `, ${Math.round(live_seconds / 60)}\u00a0min dans le live` : ''

function MarkButton({
  label,
  pressed,
  kind,
  onClick,
}: {
  label: string
  pressed: boolean
  kind: 'present' | 'absent'
  onClick: () => void
}) {
  const Icon = kind === 'present' ? Check : X
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'flex size-[52px] items-center justify-center rounded-2xl bg-surface2 outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
        pressed && (kind === 'present' ? 'bg-sage text-background' : 'bg-foreground text-background'),
      )}
    >
      <Icon className="size-[22px]" strokeWidth={2.5} aria-hidden />
    </button>
  )
}
