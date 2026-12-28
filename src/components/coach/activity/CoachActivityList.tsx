import { Link } from '@tanstack/react-router'
import { CalendarX2, Check, ChevronRight, UserMinus, UserPlus, type LucideIcon } from 'lucide-react'

import {
  groupActivityByDay,
  type CoachActivityEntry,
  type CoachActivityKind,
} from '@/lib/coach/coach-activity'
import { cn } from '@/lib/utils'

const KIND_ICON: Record<CoachActivityKind, { icon: LucideIcon; className: string }> = {
  done: { icon: Check, className: 'text-sage' },
  missed: { icon: CalendarX2, className: 'text-fat' },
  accepted: { icon: UserPlus, className: 'text-brand-accent' },
  ended: { icon: UserMinus, className: 'text-text2' },
}

const ROW_CLASS =
  'flex min-h-14 items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-focus'

function EntryLink({
  entry,
  onOpen,
}: {
  entry: CoachActivityEntry
  onOpen: (eventIds: string[]) => void
}) {
  const { icon: Icon, className } = KIND_ICON[entry.kind]
  const content = (
    <>
      <Icon className={cn('size-5 shrink-0', className)} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className={cn('block text-sm', entry.unread ? 'font-bold' : 'text-text2')}>
          <span className="font-bold text-text">{entry.clientName}</span> {entry.text}
        </span>
        {entry.detail ? <span className="block truncate text-[13px] text-text2">{entry.detail}</span> : null}
      </span>
      {entry.unread ? (
        <span className="size-2 shrink-0 rounded-full bg-accent-ui">
          <span className="sr-only">Nouveau</span>
        </span>
      ) : null}
      <ChevronRight className="size-4 shrink-0 text-text3" aria-hidden />
    </>
  )
  const shared = { className: ROW_CLASS, onClick: () => onOpen(entry.eventIds) }

  if (!entry.hasRecord) {
    return (
      <Link to="/coach/clients" {...shared}>
        {content}
      </Link>
    )
  }
  return entry.workoutId ? (
    <Link
      to="/coach/clients/$athleteId/workouts/$workoutId"
      params={{ athleteId: entry.athleteId, workoutId: entry.workoutId }}
      {...shared}
    >
      {content}
    </Link>
  ) : (
    <Link to="/coach/clients/$athleteId" params={{ athleteId: entry.athleteId }} {...shared}>
      {content}
    </Link>
  )
}

/** Nouvelles des clients, par jour : chaque ligne ouvre la séance ou la fiche concernée. */
export function CoachActivityList({
  entries,
  onOpen,
}: {
  entries: CoachActivityEntry[]
  onOpen: (eventIds: string[]) => void
}) {
  return (
    <div className="space-y-4">
      {groupActivityByDay(entries).map((day) => (
        <section key={day.key} aria-label={day.label}>
          <h3 className="px-2 pb-1 text-[13px] font-semibold text-text2 first-letter:uppercase">{day.label}</h3>
          <ul className="divide-y divide-line">
            {day.entries.map((entry) => (
              <li key={entry.id} data-testid="coach-activity-entry" data-kind={entry.kind}>
                <EntryLink entry={entry} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
