import { Link } from '@tanstack/react-router'
import { Check, ChevronRight, Hourglass } from 'lucide-react'

import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'

export function BookingStatusPill({
  status,
  position,
}: {
  status: 'confirmed' | 'waitlisted'
  position: number | null
}) {
  const confirmed = status === 'confirmed'
  const Icon = confirmed ? Check : Hourglass
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold">
      <Icon className="size-3.5" aria-hidden />
      {confirmed ? 'Confirmée' : position ? `Rang ${position}` : 'En attente'}
    </span>
  )
}

export function GroupClassOccurrenceRow({ occurrence }: { occurrence: ScheduleOccurrence }) {
  if (!occurrence.groupClass) return null
  return (
    <Link
      to="/app/cours/$sessionId"
      params={{ sessionId: occurrence.sessionId }}
      className="flex min-h-14 items-center gap-2.5 rounded-[12px] bg-surface2 px-3 py-2.5 outline-none focus-visible:outline-3 focus-visible:outline-focus"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{occurrence.title}</span>
        <span className="block text-[13px] text-text2">{occurrence.groupClass.detail}</span>
      </span>
      <BookingStatusPill {...occurrence.groupClass} />
      <ChevronRight className="size-4 shrink-0 text-text2" aria-hidden />
    </Link>
  )
}
