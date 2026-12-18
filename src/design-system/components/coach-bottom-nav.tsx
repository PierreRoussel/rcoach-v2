import { Link, useRouterState } from '@tanstack/react-router'

import { COACH_NAV_ICONS } from '@/design-system/components/coach-nav-icons'
import {
  COACH_ADMIN_MOBILE_NAV_ITEM,
  COACH_MOBILE_NAV_ITEMS,
  isCoachNavItemActive,
} from '@/lib/coach/coach-nav'
import { cn } from '@/lib/utils'

type CoachBottomNavProps = {
  showAdminNav?: boolean
}

export function CoachBottomNav({ showAdminNav = false }: CoachBottomNavProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const items = showAdminNav ? [...COACH_MOBILE_NAV_ITEMS, COACH_ADMIN_MOBILE_NAV_ITEM] : [...COACH_MOBILE_NAV_ITEMS]

  return (
    <nav
      aria-label="Navigation coach"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 grid gap-1 border-t border-line bg-bg px-1 py-1.5 pb-safe-nav md:hidden',
        showAdminNav ? 'grid-cols-5' : 'grid-cols-4',
      )}
    >
      {items.map((item) => {
        const isActive = isCoachNavItemActive(pathname, item.id, { mergedAdmin: true })
        const Icon = COACH_NAV_ICONS[item.id]
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center text-xs no-underline transition-colors focus-visible:outline-3 focus-visible:outline-offset-3',
              isActive ? 'bg-surface2 font-bold text-brand-accent' : 'font-semibold text-text2',
            )}
          >
            <Icon className="size-4" aria-hidden />
            <span className="w-full truncate">{item.shortLabel}</span>
          </Link>
        )
      })}
    </nav>
  )
}
