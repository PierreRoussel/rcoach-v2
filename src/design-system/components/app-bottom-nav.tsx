import { Link, useRouterState } from '@tanstack/react-router'
import { Activity, List, UtensilsCrossed, Users, type LucideIcon } from 'lucide-react'

import { useSocialNavBadgeCount } from '@/hooks/useFriends'
import {
  MAIN_NAV_ITEMS,
  isMainNavItemActive,
  type MainNavItemId,
} from '@/lib/app/main-nav'
import { cn } from '@/lib/utils'

const icons: Record<MainNavItemId, LucideIcon> = {
  home: Activity,
  sessions: List,
  diet: UtensilsCrossed,
  social: Users,
}

export function AppBottomNav() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const badgeCount = useSocialNavBadgeCount()

  return (
    <nav
      aria-label="Navigation principale"
      className="sticky bottom-0 z-40 flex h-[84px] items-center justify-around border-t border-line bg-bg px-3 pb-safe-nav box-border"
    >
      {MAIN_NAV_ITEMS.map((item) => {
        const isActive = isMainNavItemActive(pathname, item.id)
        const showBadge = item.id === 'social' && badgeCount > 0
        const Icon = icons[item.id]

        return (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={item.id === 'home' ? { exact: true } : undefined}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex min-w-[68px] flex-col items-center gap-1 rounded-2xl px-3.5 py-2 text-center no-underline transition-colors',
              isActive
                ? 'bg-surface2 text-brand-accent'
                : 'text-text2',
            )}
          >
            <span className="relative flex w-fit justify-center">
              <Icon className="size-6" strokeWidth={1.75} aria-hidden />
              {showBadge ? (
                <span className="absolute -right-2 -top-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[9px] font-bold text-destructive-foreground">
                  {badgeCount > 9 ? '9+' : badgeCount}
                </span>
              ) : null}
            </span>
            <span
              className={cn(
                'text-xs',
                isActive ? 'font-bold' : 'font-semibold',
              )}
            >
              {item.label}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
