import { Link } from '@tanstack/react-router'
import { CalendarX, Check, ChevronRight } from 'lucide-react'

import { Pill } from '@/design-system'
import { capitalize, formatTimeRange } from '@/lib/group-class/format'
import { occupancyLabel } from '@/lib/group-class/occupancy'
import { formatDateKey } from '@/lib/group-class/recurrence'
import type { CoachCalendarSession } from '@/lib/group-class/types'
import { groupByDay, placeDaySessions, visibleHours } from '@/lib/group-class/week'
import { cn } from '@/lib/utils'

const HOUR_HEIGHT = 60

export function OccupancyPill({ session }: { session: CoachCalendarSession }) {
  const label = occupancyLabel(session)
  if (session.status === 'cancelled') {
    return (
      <Pill className="shrink-0 bg-soft-peach text-soft-peach-fg">
        <CalendarX className="size-3.5" aria-hidden />
        {label}
      </Pill>
    )
  }
  const full = session.confirmed >= session.capacity
  return (
    <Pill tone={full ? 'secondary' : 'default'} className="shrink-0 tabular-nums">
      {full ? <Check className="size-3.5" aria-hidden /> : null}
      {label}
    </Pill>
  )
}

type CalendarProps = { sessions: CoachCalendarSession[]; days: string[]; today: string }

const dayParts = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' })
const shortDay = (dateKey: string) => dayParts.format(new Date(`${dateKey}T12:00:00`))

/** Semaine en grille horaire (ordinateur). */
export function WeekGrid({ sessions, days, today }: CalendarProps) {
  const byDay = groupByDay(sessions)
  const { from, to } = visibleHours(sessions)
  const hours = Array.from({ length: to - from }, (_, index) => from + index)

  return (
    <section className="rounded-[20px] bg-surface p-4" aria-label="Séances de la semaine">
      <div className="grid grid-cols-[44px_repeat(7,minmax(0,1fr))]">
        <span />
        {days.map((day) => (
          <div key={day} className="px-1 pb-3 text-center text-sm">
            <span
              aria-current={day === today ? 'date' : undefined}
              className={cn(
                'inline-block rounded-xl px-3 py-1.5 font-bold',
                day === today && 'bg-surface2 text-brand-accent',
              )}
            >
              {shortDay(day)}
            </span>
          </div>
        ))}
        <div aria-hidden>
          {hours.map((hour) => (
            <div key={hour} className="-translate-y-2 text-xs text-text2 tabular-nums" style={{ height: HOUR_HEIGHT }}>
              {hour}&nbsp;h
            </div>
          ))}
        </div>
        {days.map((day) => (
          <ul
            key={day}
            aria-label={capitalize(formatDateKey(day))}
            className="relative border-l border-line"
            style={{ height: hours.length * HOUR_HEIGHT }}
          >
            {hours.map((hour, index) => (
              <li
                key={hour}
                aria-hidden
                className="absolute inset-x-0 border-t border-line"
                style={{ top: index * HOUR_HEIGHT }}
              />
            ))}
            {placeDaySessions(byDay.get(day) ?? []).map(({ session, start, hours: length, lane, lanes }) => {
              const cancelled = session.status === 'cancelled'
              return (
                <li
                  key={session.id}
                  className="absolute p-0.5"
                  style={{
                    top: (start - from) * HOUR_HEIGHT,
                    height: length * HOUR_HEIGHT,
                    left: `${(lane / lanes) * 100}%`,
                    width: `${100 / lanes}%`,
                  }}
                >
                  <Link
                    to="/coach/classes/sessions/$sessionId"
                    params={{ sessionId: session.id }}
                    className={cn(
                      'block h-full overflow-hidden rounded-[10px] px-2 py-1.5 text-xs leading-snug outline-none focus-visible:outline-3 focus-visible:outline-focus',
                      cancelled
                        ? 'border border-dashed border-line-strong text-text2'
                        : session.confirmed >= session.capacity
                          ? 'bg-soft-secondary'
                          : 'bg-surface2',
                    )}
                  >
                    <span className={cn('line-clamp-2 text-[13px] font-bold', cancelled && 'line-through')}>
                      {session.title}
                    </span>
                    <span className="block">
                      {formatTimeRange(session.starts_at, session.ends_at, session.time_zone)}
                    </span>
                    <span className="block font-semibold tabular-nums">{occupancyLabel(session)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        ))}
      </div>
    </section>
  )
}

/** Semaine en liste par jour (mobile). */
export function WeekList({ sessions, days, today }: CalendarProps) {
  const byDay = groupByDay(sessions)
  return (
    <div className="flex flex-col gap-4">
      {days
        .filter((day) => byDay.has(day))
        .map((day) => (
          <section key={day} className="flex flex-col gap-2" aria-labelledby={`jour-${day}`}>
            <div className="flex items-center justify-between">
              <h3 id={`jour-${day}`} className={cn('text-sm font-bold', day === today && 'text-brand-accent')}>
                {capitalize(formatDateKey(day))}
              </h3>
              {day === today ? <span className="text-[13px] text-text2">Aujourd’hui</span> : null}
            </div>
            <ul className="flex flex-col gap-2">
              {byDay.get(day)!.map((session) => (
                <li key={session.id}>
                  <Link
                    to="/coach/classes/sessions/$sessionId"
                    params={{ sessionId: session.id }}
                    className="flex flex-col gap-2 rounded-[20px] bg-surface p-4 outline-none focus-visible:outline-3 focus-visible:outline-focus"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span
                        className={cn(
                          'min-w-0 text-[15px] font-bold',
                          session.status === 'cancelled' && 'text-text2 line-through',
                        )}
                      >
                        {session.title}
                      </span>
                      <ChevronRight className="size-[18px] shrink-0 text-text2" aria-hidden />
                    </span>
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] text-text2">
                        {formatTimeRange(session.starts_at, session.ends_at, session.time_zone)}
                      </span>
                      <OccupancyPill session={session} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  )
}
