import { Link } from '@tanstack/react-router'
import { Bell } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useCoachActivity } from '@/hooks/useCoachActivity'
import { activityBadgeLabel } from '@/lib/coach/coach-activity'
import { countLabel } from '@/lib/i18n/plural'
import { cn } from '@/lib/utils'

const COUNT_CLASS =
  'inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-cta px-1.5 text-xs font-bold tabular-nums text-cta-fg'

/** Nombre de nouveautés, à côté de « Fil d’actualité » dans la sidebar. */
export function CoachActivityCount({ className }: { className?: string }) {
  const { unreadCount } = useCoachActivity()
  const label = activityBadgeLabel(unreadCount)
  if (!label) return null
  return (
    <span className={cn(COUNT_CLASS, className)} data-testid="coach-activity-count">
      {label}
      <span className="sr-only"> non lues</span>
    </span>
  )
}

/** Mobile : cloche de l'en-tête (le fil n'a pas d'onglet dans la barre du bas). */
export function CoachActivityBell() {
  const { unreadCount } = useCoachActivity()
  const label = activityBadgeLabel(unreadCount)
  return (
    <Button variant="ghost" size="icon" className="relative bg-transparent" asChild>
      <Link
        to="/coach/activity"
        aria-label={
          label ? `Fil d’actualité, ${countLabel(unreadCount, 'nouveauté')}` : 'Fil d’actualité'
        }
        data-testid="coach-activity-bell"
      >
        <Bell className="size-5" aria-hidden />
        {label ? (
          <span aria-hidden className={cn(COUNT_CLASS, 'absolute -top-0.5 -right-0.5')}>
            {label}
          </span>
        ) : null}
      </Link>
    </Button>
  )
}
