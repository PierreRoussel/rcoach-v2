import { Link } from '@tanstack/react-router'
import { CalendarDays, ChevronRight } from 'lucide-react'

import { Pill } from '@/design-system'
import {
  PROGRAM_OVERVIEW_STATUS_LABEL,
  formatProgramPeriod,
  type ProgramOverviewItem,
} from '@/lib/coach/program-overview'
import { cn } from '@/lib/utils'

function initials(name: string | null) {
  if (!name) {
    return '?'
  }
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join('') || '?'
  )
}

/** Programme attribué à un client : client, statut, progression, période. */
export function ProgramClientCard({ item }: { item: ProgramOverviewItem }) {
  const period = formatProgramPeriod(item.startDate, item.endDate)
  const weekLabel =
    item.status === 'active' && item.currentWeek != null
      ? `Semaine ${item.currentWeek} sur ${item.totalWeeks}`
      : `${item.totalWeeks} semaine${item.totalWeeks > 1 ? 's' : ''}`

  return (
    <Link
      to="/coach/programs/$programId"
      params={{ programId: item.program.id }}
      search={{}}
      className="group flex h-full flex-col gap-4 rounded-[20px] bg-surface p-5 transition-colors hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
      aria-label={`${item.program.name}, ${item.clientName ?? 'client'} : ${PROGRAM_OVERVIEW_STATUS_LABEL[item.status]}, ${item.doneSessions} séances réalisées sur ${item.totalSessions}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-sm font-bold text-brand-accent group-hover:bg-surface"
        >
          {initials(item.clientName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold text-text">
            {item.clientName ?? 'Client'}
          </p>
          <p className="truncate text-[13px] text-text2">{item.program.name}</p>
        </div>
        <Pill
          tone={item.status === 'active' ? 'secondary' : 'default'}
          className="shrink-0"
        >
          {PROGRAM_OVERVIEW_STATUS_LABEL[item.status]}
        </Pill>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3 text-[13px]">
          <span className="font-semibold text-text">{weekLabel}</span>
          <span className="tabular-nums text-text2">
            {item.doneSessions} / {item.totalSessions} séances
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-surface2 group-hover:bg-surface"
          role="progressbar"
          aria-label="Progression du programme"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={item.percent}
        >
          <div
            className={cn(
              'h-full rounded-full',
              item.status === 'active' ? 'bg-sage' : 'bg-line-strong',
            )}
            style={{ width: `${item.percent}%` }}
          />
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 text-[13px] text-text2">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <CalendarDays className="size-4" aria-hidden />
          {period ?? 'Dates à définir'}
        </span>
        <ChevronRight className="size-4 text-text3" aria-hidden />
      </div>
    </Link>
  )
}
