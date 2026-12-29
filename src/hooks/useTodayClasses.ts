import { isSameDay } from 'date-fns'

import { useCoachGroupClassesToday } from '@/hooks/useCoachGroupClasses'
import { useNow } from '@/hooks/useNow'
import { ATTENDANCE_CLOSES_MS, CHECK_IN_OPENS_MS } from '@/lib/group-class/booking'
import type { CoachCalendarSession } from '@/lib/group-class/types'

/** Séances du jour à mener : jusqu'à la fin, puis tant que l'appel n'est pas complet. */
export function useTodayClasses(): Array<CoachCalendarSession & { attendanceOpen: boolean }> {
  const now = useNow()
  const { data } = useCoachGroupClassesToday()
  return (data?.sessions ?? [])
    .filter((session) => {
      if (session.status !== 'scheduled' || !isSameDay(session.starts_at, now)) return false
      const ends = Date.parse(session.ends_at)
      const complete = session.present + session.absent >= session.confirmed
      return now < ends || (!complete && now < ends + ATTENDANCE_CLOSES_MS)
    })
    .map((session) => ({ ...session, attendanceOpen: now >= Date.parse(session.starts_at) - CHECK_IN_OPENS_MS }))
}
