import { useRef, useState } from 'react'

import { useSetAttendance } from '@/hooks/useCoachGroupClasses'
import type { Attendance, Attendee } from '@/lib/group-class/types'

type Mark = { attendance: Attendance | null; state: 'saving' | 'failed'; version: number }

/**
 * Appel debout, téléphone en main : chaque geste s'affiche tout de suite et reste visible,
 * marqué « non enregistré », tant que le serveur ne l'a pas accepté.
 */
export function useAttendanceMarks(sessionId: string, attendees: Attendee[]) {
  const [marks, setMarks] = useState<ReadonlyMap<string, Mark>>(new Map())
  const [error, setError] = useState<unknown>(null)
  const version = useRef(0)
  const { mutateAsync } = useSetAttendance(sessionId)

  function send(bookingIds: string[], attendance: Attendance | null, onlyPending = false) {
    if (bookingIds.length === 0) return
    const current = ++version.current
    setError(null)
    setMarks((before) => {
      const next = new Map(before)
      for (const id of bookingIds) next.set(id, { attendance, state: 'saving', version: current })
      return next
    })
    // Un geste plus récent sur la même personne garde la main sur cette réponse.
    const settle = (mark: Mark | null) =>
      setMarks((before) => {
        const next = new Map(before)
        for (const id of bookingIds) {
          if (next.get(id)?.version !== current) continue
          if (mark) next.set(id, mark)
          else next.delete(id)
        }
        return next
      })
    // Une promesse par geste : les rappels de `mutate` ne suivent que le dernier appel, et un
    // échec suivi d'un autre appui passerait pour enregistré.
    mutateAsync({ bookingIds, attendance, onlyPending }).then(
      () => settle(null),
      (failure: unknown) => {
        setError(failure)
        settle({ attendance, state: 'failed', version: current })
      },
    )
  }

  const rows = attendees.map((attendee) => {
    const mark = marks.get(attendee.booking_id)
    return {
      attendee,
      attendance: mark ? mark.attendance : attendee.attendance,
      unsaved: mark?.state === 'failed',
    }
  })
  const pending = rows.filter((row) => row.attendance === null)

  return {
    rows,
    error,
    present: rows.filter((row) => row.attendance === 'present').length,
    absent: rows.filter((row) => row.attendance === 'absent').length,
    pending: pending.length,
    unsaved: rows.filter((row) => row.unsaved).length,
    mark: (bookingId: string, attendance: Attendance | null) => send([bookingId], attendance),
    markPendingPresent: () =>
      send(
        pending.map((row) => row.attendee.booking_id),
        'present',
        true,
      ),
    retry: () => {
      for (const attendance of ['present', 'absent', null] as const) {
        send(
          rows
            .filter((row) => row.unsaved && row.attendance === attendance)
            .map((row) => row.attendee.booking_id),
          attendance,
        )
      }
    },
  }
}
