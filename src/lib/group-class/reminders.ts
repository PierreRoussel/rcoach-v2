import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

import { isActiveBooking, startOf } from '@/lib/group-class/booking'
import { formatTime } from '@/lib/group-class/format'
import type { MyBooking } from '@/lib/group-class/types'

const LEAD_MS = 2 * 3_600_000
/** Sous 10 000 : au-dessus, l'annulation des rappels d'essai Premium les supprimerait. */
const FIRST_ID = 9_000
const MAX_REMINDERS = 40

export type ClassReminder = { id: number; title: string; body: string; at: Date; route: string }

/** Rappels des prochains cours confirmés, 2 h avant. */
export function classReminders(
  bookings: readonly MyBooking[],
  enabled: boolean,
  now: number,
): ClassReminder[] {
  if (!enabled) return []
  return bookings
    .filter(
      (booking) =>
        isActiveBooking(booking) &&
        booking.my_status === 'confirmed' &&
        startOf(booking) - LEAD_MS > now,
    )
    .sort((a, b) => startOf(a) - startOf(b))
    .slice(0, MAX_REMINDERS)
    .map((booking, index) => ({
      id: FIRST_ID + index,
      title: booking.title,
      // Le téléphone peut être resté fermé depuis une annulation : le rappel ne promet rien.
      body: `Cours prévu à ${formatTime(booking.starts_at, booking.time_zone)}. Vérifie qu’il est maintenu.`,
      at: new Date(startOf(booking) - LEAD_MS),
      route: `/app/cours/${booking.id}`,
    }))
}

/** Remplace tous les rappels de cours du téléphone. Aucun accord n'est demandé ici. */
export async function syncClassReminders(reminders: readonly ClassReminder[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const { notifications: pending } = await LocalNotifications.getPending()
  const stale = pending.filter(({ id }) => id >= FIRST_ID && id < FIRST_ID + MAX_REMINDERS)
  if (stale.length > 0) {
    await LocalNotifications.cancel({ notifications: stale.map(({ id }) => ({ id })) })
  }
  if (reminders.length === 0) return
  const { display } = await LocalNotifications.checkPermissions()
  if (display !== 'granted') return
  await LocalNotifications.schedule({
    notifications: reminders.map(({ id, title, body, at, route }) => ({
      id,
      title,
      body,
      schedule: { at },
      extra: { route },
    })),
  })
}

/** Demandé après une réservation, quand le rappel a un sens. */
export async function requestReminderPermission(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const { display } = await LocalNotifications.checkPermissions()
  if (display === 'prompt' || display === 'prompt-with-rationale') {
    await LocalNotifications.requestPermissions()
  }
}
