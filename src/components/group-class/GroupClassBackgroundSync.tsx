import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'

import { useReadClassHeartRate } from '@/hooks/useClassHeartRate'
import { useMyGroupClassBookings } from '@/hooks/useGroupClassBookings'
import { bookingsAwaitingHeartRate } from '@/lib/group-class/booking'
import { classReminders, syncClassReminders } from '@/lib/group-class/reminders'

/** Téléphone uniquement : rappels locaux et lecture différée du cardio, à chaque ouverture. */
export function GroupClassBackgroundSync() {
  return Capacitor.isNativePlatform() ? <NativeSync /> : null
}

function NativeSync() {
  const { data, dataUpdatedAt } = useMyGroupClassBookings()
  const readHeartRate = useReadClassHeartRate()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  useEffect(() => {
    if (!data) return
    void syncClassReminders(
      classReminders(data.bookings, data.reminders_enabled, Date.now()),
    ).catch(() => undefined)
  }, [data])

  useEffect(() => {
    if (!data) return
    let active = true
    void (async () => {
      let found = false
      for (const { workout } of bookingsAwaitingHeartRate(data.bookings, Date.now())) {
        if (!active || !workout?.ended_at) continue
        const span = { id: workout.id, started_at: workout.started_at, ended_at: workout.ended_at }
        found = (await readHeartRate(span).catch(() => false)) || found
      }
      if (!found || !active) return
      void queryClient.invalidateQueries({ queryKey: ['workouts'] })
      void queryClient.invalidateQueries({ queryKey: ['group-classes'] })
    })()
    return () => {
      active = false
    }
    // `dataUpdatedAt` : une nouvelle lecture des réservations vaut un nouvel essai.
  }, [data, dataUpdatedAt, readHeartRate, queryClient])

  useEffect(() => {
    const resume = App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void queryClient.invalidateQueries({ queryKey: ['group-classes', 'mine'] })
    })
    const tap = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      const route = (notification.extra as { route?: string } | undefined)?.route
      const sessionId = route?.match(/^\/app\/cours\/([0-9a-f-]{36})$/)?.[1]
      if (sessionId) void navigate({ to: '/app/cours/$sessionId', params: { sessionId } })
    })
    return () => {
      void resume.then((handle) => handle.remove())
      void tap.then((handle) => handle.remove())
    }
  }, [navigate, queryClient])

  return null
}
