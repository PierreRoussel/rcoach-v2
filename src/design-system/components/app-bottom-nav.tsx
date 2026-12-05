import { Link, useRouterState } from '@tanstack/react-router'
import { Activity, List, UtensilsCrossed, UserRound } from 'lucide-react'

import { useProfileNavBadgeCount } from '@/hooks/useFriends'
import { cn } from '@/lib/utils'

const items = [
  { to: '/app', label: 'Home', icon: Activity, exact: true },
  { to: '/app/sessions', label: 'Séances', icon: List },
  { to: '/app/diet', label: 'Diète', icon: UtensilsCrossed },
  { to: '/app/profile', label: 'Profil', icon: UserRound, badge: true },
] as const

function isNavItemActive(pathname: string, item: (typeof items)[number]) {
  if ('exact' in item && item.exact) {
    return pathname === '/app' || pathname === '/app/'
  }

  if (item.to === '/app/sessions') {
    return pathname.startsWith('/app/sessions') || pathname.startsWith('/app/stats')
  }

  if (item.to === '/app/diet') {
    return pathname.startsWith('/app/diet')
  }

  return pathname.startsWith(item.to)
}

export function AppBottomNav() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const badgeCount = useProfileNavBadgeCount()

  return (
    <nav
      aria-label="Navigation principale"
      className="sticky bottom-0 z-40 flex h-[84px] items-center justify-around border-t border-line bg-bg px-3 pb-safe-nav box-border"
    >
      {items.map((item) => {
        const isActive = isNavItemActive(pathname, item)
        const showBadge = 'badge' in item && item.badge && badgeCount > 0

        return (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={'exact' in item && item.exact ? { exact: true } : undefined}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'flex min-w-[68px] flex-col items-center gap-1 rounded-2xl px-3.5 py-2 text-center no-underline transition-colors',
              isActive
                ? 'bg-surface2 text-brand-accent'
                : 'text-text2',
            )}
          >
            <span className="relative flex w-fit justify-center">
              <item.icon className="size-6" strokeWidth={1.75} aria-hidden />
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
