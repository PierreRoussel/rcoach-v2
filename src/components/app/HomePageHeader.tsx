import { Link } from '@tanstack/react-router'
import { CalendarDays } from 'lucide-react'
import { useMemo } from 'react'

import { Button } from '@/components/ui/button'
import { formatTodayDateLabel } from '@/lib/schedule/today-reminders'

function getFirstName(displayName: string | null | undefined): string {
  if (!displayName?.trim()) {
    return 'athlète'
  }

  const trimmed = displayName.trim()
  const spaceIndex = trimmed.indexOf(' ')
  return spaceIndex === -1 ? trimmed : trimmed.slice(0, spaceIndex)
}

function getInitial(displayName: string | null | undefined): string {
  const name = getFirstName(displayName)
  return name.charAt(0).toUpperCase()
}

type HomePageHeaderProps = {
  displayName?: string | null
}

export function HomePageHeader({ displayName }: HomePageHeaderProps) {
  const firstName = useMemo(() => getFirstName(displayName), [displayName])
  const initial = useMemo(() => getInitial(displayName), [displayName])
  const dateLabel = useMemo(() => {
    const raw = formatTodayDateLabel()
    return raw.charAt(0).toUpperCase() + raw.slice(1)
  }, [])

  return (
    <div className="flex items-center gap-3">
      <div
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-base font-bold text-brand-accent"
        aria-hidden
      >
        {initial}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-base font-bold">Bonjour, {firstName}</div>
        <div className="truncate text-[13px] text-text2">{dateLabel}</div>
      </div>
      <Button variant="ghost" size="icon" className="bg-surface" asChild>
        <Link to="/app/planning" aria-label="Ouvrir mon calendrier">
          <CalendarDays className="size-5" strokeWidth={1.75} aria-hidden />
        </Link>
      </Button>
    </div>
  )
}
