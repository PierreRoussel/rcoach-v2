import { endOf, isActiveBooking } from '@/lib/group-class/booking'
import { formatTimeRange, localDateKey, localTimeKey } from '@/lib/group-class/format'
import { deviceTimeZone, onlineLabel } from '@/lib/group-class/labels'
import type { MyBooking } from '@/lib/group-class/types'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'

/**
 * Réservations à afficher « Planifié ». Le jour est celui de l'appareil, comme le reste du calendrier.
 * Une fois le cours fini, c'est la séance de l'historique qui s'affiche, ou rien : pas de « Manqué ».
 */
export function groupClassOccurrences(
  bookings: readonly MyBooking[],
  now: number,
  zone = deviceTimeZone(),
): ScheduleOccurrence[] {
  return bookings
    .filter((booking) => isActiveBooking(booking) && !booking.workout && endOf(booking) > now)
    .map((booking) => ({
      date: localDateKey(booking.starts_at, zone),
      sessionId: booking.id,
      title: booking.title,
      workoutTemplateId: null,
      workoutTemplateName: null,
      timeLocal: `${localTimeKey(booking.starts_at, zone)}:00`,
      groupClass: {
        status: booking.my_status === 'waitlisted' ? 'waitlisted' : 'confirmed',
        position: booking.position,
        detail: [
          formatTimeRange(booking.starts_at, booking.ends_at, booking.time_zone),
          booking.online ? onlineLabel(booking) : booking.venue,
        ]
          .filter(Boolean)
          .join(', '),
      },
    }))
}
