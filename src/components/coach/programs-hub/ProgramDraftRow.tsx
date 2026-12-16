import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { Pill } from '@/design-system'
import {
  PROGRAM_OVERVIEW_STATUS_LABEL,
  formatProgramPeriod,
  type ProgramOverviewItem,
} from '@/lib/coach/program-overview'

/** Ligne compacte : brouillon, ancien programme ou programme terminé. */
export function ProgramDraftRow({ item }: { item: ProgramOverviewItem }) {
  const meta = [
    `${item.totalSessions} séance${item.totalSessions > 1 ? 's' : ''}`,
    item.program.is_template ? null : `${item.totalWeeks} sem.`,
    item.status === 'finished'
      ? item.clientName
        ? `${item.clientName} · ${item.doneSessions}/${item.totalSessions} réalisées`
        : null
      : null,
    item.status === 'finished' ? formatProgramPeriod(item.startDate, item.endDate) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const action =
    item.status === 'draft'
      ? 'Attribuer'
      : item.status === 'legacy'
        ? 'Convertir'
        : 'Ouvrir'

  return (
    <Link
      to="/coach/programs/$programId"
      params={{ programId: item.program.id }}
      search={{}}
      className="group flex min-h-16 items-center gap-3 rounded-[12px] px-3 py-2.5 transition-colors hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-text">{item.program.name}</p>
        <p className="truncate text-[13px] tabular-nums text-text2">{meta}</p>
      </div>
      <Pill className="hidden shrink-0 sm:inline-flex">
        {PROGRAM_OVERVIEW_STATUS_LABEL[item.status]}
      </Pill>
      <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-brand-accent">
        {action}
        <ChevronRight className="size-4" aria-hidden />
      </span>
    </Link>
  )
}
