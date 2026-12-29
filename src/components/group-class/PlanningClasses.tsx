import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarCheck, ChevronRight, QrCode } from 'lucide-react'
import { toast } from 'sonner'

import { BookingStatusPill } from '@/components/group-class/GroupClassOccurrenceRow'
import { CARD, SwitchRow } from '@/components/group-class/class-ui'
import { Button } from '@/components/ui/button'
import { ListSkeleton, QueryErrorState } from '@/design-system'
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner'
import { useMyGroupClassBookings, useSetGroupClassReminders } from '@/hooks/useGroupClassBookings'
import { useNow } from '@/hooks/useNow'
import { freeSeats, isActiveBooking, endOf } from '@/lib/group-class/booking'
import { describeClassError } from '@/lib/group-class/errors'
import { formatTime } from '@/lib/group-class/format'
import { slotDay } from '@/lib/group-class/labels'
import type { AvailableSession } from '@/lib/group-class/types'
import { checkInTokenFromScan } from '@/lib/group-class/urls'

const ROW =
  'flex min-h-14 items-center gap-2.5 rounded-[12px] bg-surface2 px-3.5 py-2.5 outline-none focus-visible:outline-3 focus-visible:outline-focus'

/** Sous le calendrier filtré : mes réservations, les cours de mes coachs, le QR et les rappels. */
export function PlanningClasses() {
  const now = useNow()
  const navigate = useNavigate()
  const query = useMyGroupClassBookings()
  const reminders = useSetGroupClassReminders()
  const { requestScan, scanner } = useBarcodeScanner('qr')

  async function scan() {
    const text = await requestScan()
    if (text === null) return
    const token = checkInTokenFromScan(text)
    if (token) void navigate({ to: '/cours/presence/$token', params: { token } })
    else toast.error('Ce n’est pas le QR code d’un cours RCoach.')
  }

  if (query.isPending) return <ListSkeleton rows={2} label="Chargement de tes cours" />
  if (!query.data) {
    return (
      <QueryErrorState
        error={query.error}
        fallbackMessage={describeClassError(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  }

  const { bookings, available, reminders_enabled } = query.data
  const mine = bookings.filter((booking) => isActiveBooking(booking) && endOf(booking) > now)
  const byCoach = new Map<string, AvailableSession[]>()
  for (const session of available) {
    byCoach.set(session.coach_name, [...(byCoach.get(session.coach_name) ?? []), session])
  }

  return (
    <>
      {scanner}
      <section className={CARD}>
        <h2 className="text-base font-bold">Mes réservations</h2>
        {mine.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {mine.map((booking) => (
              <li key={booking.id}>
                <Link to="/app/cours/$sessionId" params={{ sessionId: booking.id }} className={ROW}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold">{slotDay(booking, { year: false })}</span>
                    <span className="block text-[13px] text-text2">
                      {booking.title}, {formatTime(booking.starts_at, booking.time_zone)}
                    </span>
                  </span>
                  <BookingStatusPill
                    status={booking.my_status === 'waitlisted' ? 'waitlisted' : 'confirmed'}
                    position={booking.position}
                  />
                  <ChevronRight className="size-4 shrink-0 text-text2" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-[12px] bg-surface2 px-5 py-7 text-center">
            <CalendarCheck className="size-8 text-accent-ui" strokeWidth={1.5} aria-hidden />
            <p className="text-sm text-text2">
              Aucun cours réservé. Ouvre le lien partagé par ton coach pour prendre une place.
            </p>
          </div>
        )}
      </section>

      {[...byCoach].map(([coach, sessions]) => (
        <section key={coach} className={CARD}>
          <h2 className="text-base font-bold">Cours de {coach}</h2>
          <ul className="flex flex-col gap-2">
            {sessions.map((session) => {
              const free = freeSeats(session)
              return (
                <li key={session.id}>
                  <Link
                    to="/cours/$token"
                    params={{ token: session.share_token }}
                    search={{ seance: session.id }}
                    className={ROW}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold">{slotDay(session, { year: false })}</span>
                      <span className="block text-[13px] text-text2">
                        {session.title}, {formatTime(session.starts_at, session.time_zone)}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold tabular-nums">
                      {free === 0 ? 'Complet' : `${free} ${free > 1 ? 'places' : 'place'}`}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-text2" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <section className={CARD}>
        <div>
          <h2 className="text-base font-bold">Tu es sur place ?</h2>
          <p className="text-[13px] text-text2">
            Scanne le QR code affiché par le coach pour être marqué présent, même sans réservation.
          </p>
        </div>
        <Button variant="pill" onClick={() => void scan()}>
          <QrCode className="size-5" aria-hidden />
          Scanner le QR du cours
        </Button>
      </section>

      <section className={CARD}>
        <SwitchRow
          id="class-reminders"
          label="Rappels des cours"
          hint="Un email la veille et, sur Android, une notification 2 h avant. Les annulations et changements d’horaire sont toujours envoyés."
          checked={reminders.isPending ? reminders.variables : reminders_enabled}
          disabled={reminders.isPending}
          onChange={(enabled) =>
            reminders.mutate(enabled, { onError: (error) => toast.error(describeClassError(error)) })
          }
        />
      </section>
    </>
  )
}
