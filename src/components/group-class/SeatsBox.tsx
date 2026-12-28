import { Hourglass, Users } from 'lucide-react'

import { freeSeats } from '@/lib/group-class/booking'
import { plural, seatsLeft } from '@/lib/group-class/labels'
import type { PublicSession } from '@/lib/group-class/types'

export function SeatsBox({ session, waitlist }: { session: PublicSession; waitlist: boolean }) {
  const free = freeSeats(session)
  const Icon = free === 0 ? Hourglass : Users
  const waiting = !waitlist
    ? ''
    : session.waitlisted === 0
      ? ' Personne en attente.'
      : ` ${session.waitlisted} en attente.`
  return (
    <div className="flex items-center gap-3 rounded-[12px] bg-surface2 px-4 py-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-accent-ui">
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-[15px] font-bold">
          {free === 0 ? 'Complet' : free === 1 ? 'Il reste 1 place' : seatsLeft(free)}
        </p>
        <p className="text-[13px] text-text2">
          {plural(session.confirmed, 'inscrit')} sur {session.capacity}
          {free === 0 ? `.${waiting}` : ''}
        </p>
      </div>
    </div>
  )
}
