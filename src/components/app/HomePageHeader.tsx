import { Link } from '@tanstack/react-router'
import { CalendarDays } from 'lucide-react'
import { useMemo } from 'react'

import { ProfileAvatarLink } from '@/components/profile/ProfileAvatarLink'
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

type HomePageHeaderProps = {
  displayName?: string | null
  avatarUrl?: string | null
  isPremium?: boolean
}

export function HomePageHeader({
  displayName,
  avatarUrl,
  isPremium = false,
}: HomePageHeaderProps) {
  const firstName = useMemo(() => getFirstName(displayName), [displayName])
  const dateLabel = useMemo(() => {
    const raw = formatTodayDateLabel()
    return raw.charAt(0).toUpperCase() + raw.slice(1)
  }, [])

  return (
    <div className="flex items-center gap-3">
      <ProfileAvatarLink
        displayName={displayName?.trim() || 'athlète'}
        avatarUrl={avatarUrl}
        isPremium={isPremium}
        size="lg"
      />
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
