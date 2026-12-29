import {
  createFileRoute,
  Link,
  Navigate,
  Outlet,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import { CircleHelp, LogOut, UserRound } from 'lucide-react'
import { useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { CoachActivityBell, CoachActivityCount } from '@/components/coach/activity/CoachActivityBadge'
import { NewBookingsCount } from '@/components/group-class/coach/NewBookingsCount'
import { CoachAccountMenu } from '@/components/coach/CoachAccountMenu'
import { CoachPageSkeleton } from '@/components/coach/CoachPageSkeleton'
import { BrandLogo, COACH_NAV_ICONS, CoachBottomNav, SkipLink, ThemeToggle } from '@/design-system'
import { requireCoachProfile } from '@/lib/auth/guards'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { askKeepPrivateData } from '@/lib/cycle/actions'
import { signOutAndClearLocalData } from '@/lib/auth/sign-out'
import { confirmSignOutWithActiveWorkout } from '@/lib/workout/replace-active-workout'
import { confirmSignOutWithPendingNutrition } from '@/lib/nutrition/sign-out-pending-nutrition'
import { runNutritionSync } from '@/hooks/useNutritionSync'
import { GlobalConfirmDialog } from '@/components/ui/GlobalConfirmDialog'
import { queryClient } from '@/lib/query-client'
import { COACH_LANDING_PATH, resolveCoachAccess } from '@/lib/coach/coach-access'
import {
  COACH_ADMIN_NAV_ITEMS,
  COACH_NAV_ITEMS,
  isCoachNavItemActive,
} from '@/lib/coach/coach-nav'
import { cn } from '@/lib/utils'
import { isAdminProfile } from '@/lib/profile/roles'
import { useMyProfile } from '@/hooks/useProfile'
import { useFocusMainOnNavigation } from '@/hooks/useFocusMainOnNavigation'
import { PageMeta } from '@/lib/seo/PageMeta'
import { createSectionNotFoundRedirect } from '@/lib/router/section-not-found-redirect'
import { StandaloneDocumentLink } from '@/components/legal/StandaloneDocumentLink'
import { COACH_HELP_PATH } from '@/lib/help/help-meta'

export const Route = createFileRoute('/coach')({
  beforeLoad: ({ search }) => requireCoachProfile({ search }),
  component: CoachLayout,
  notFoundComponent: createSectionNotFoundRedirect('/coach'),
})

const COACH_MAIN_ID = 'coach-main'

function CoachLayout() {
  const { nhost, isAuthenticated, isLoading: authLoading, user } = useAuth()
  const navigate = useNavigate()
  const { data: profile, isLoading: profileLoading } = useMyProfile()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const mainRef = useRef<HTMLElement>(null)
  useFocusMainOnNavigation(mainRef)

  // Pendant la déconnexion, la garde d'accès verrait un visiteur anonyme et renverrait
  // vers la page commerciale coach avant la navigation vers la connexion.
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    if (!(await confirmSignOutWithActiveWorkout())) return
    // Les modifications nutrition non envoyées sont effacées à la déconnexion.
    if (
      !(await confirmSignOutWithPendingNutrition({
        userId: user?.id ?? null,
        sync: () => runNutritionSync(nhost, queryClient),
      }))
    ) {
      return
    }
    await askKeepPrivateData(user?.id ?? null)
    setSigningOut(true)
    try {
      await signOutAndClearLocalData({ nhost, queryClient })
      await navigate({ to: '/auth/login' })
    } catch (error) {
      setSigningOut(false)
      throw error
    }
  }

  const access = resolveCoachAccess({
    isAuthenticated,
    profile,
    isLoading: authLoading || profileLoading,
  })
  const showAdminNav = isAdminProfile(profile)
  const sidebarItems = showAdminNav ? [...COACH_NAV_ITEMS, ...COACH_ADMIN_NAV_ITEMS] : COACH_NAV_ITEMS

  if (access === 'loading' || signingOut) {
    // Coque du layout pendant le chargement du profil (plutôt qu'un écran vide).
    return (
      <div className="min-h-svh bg-background md:grid md:grid-cols-[260px_1fr]" aria-busy="true">
        <aside className="hidden border-r border-sidebar-border bg-sidebar p-5 md:block">
          <BrandLogo />
        </aside>
        <main className="p-4 md:p-8">
          <CoachPageSkeleton variant="dashboard" />
        </main>
      </div>
    )
  }
  if (access === 'landing') {
    return <Navigate to={COACH_LANDING_PATH} replace />
  }

  return (
    <div className="min-h-svh bg-background md:grid md:grid-cols-[260px_1fr]">
      <SkipLink targetId={COACH_MAIN_ID} />
      <PageMeta
        title="Espace coach"
        description="Espace privé Coach ERP RCoach."
        path="/coach"
        noIndex
      />
      <aside className="hidden border-r border-sidebar-border bg-sidebar p-5 md:block">
        <BrandLogo />
        <p className="mt-6 mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Coach ERP
        </p>
        <nav aria-label="Navigation coach" className="space-y-1 text-sm">
          {sidebarItems.map((item) => {
            const isActive = isCoachNavItemActive(pathname, item.id)
            const Icon = COACH_NAV_ICONS[item.id]
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 focus-visible:outline-3 focus-visible:outline-offset-3',
                  isActive
                    ? 'bg-sidebar-accent font-bold text-brand-accent'
                    : 'text-sidebar-foreground hover:bg-sidebar-accent',
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {item.label}
                {item.id === 'activity' ? <CoachActivityCount className="ml-auto" /> : null}
                {item.id === 'classes' ? <NewBookingsCount className="ml-auto" /> : null}
              </Link>
            )
          })}
          <StandaloneDocumentLink
            path={COACH_HELP_PATH}
            className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent focus-visible:outline-3 focus-visible:outline-offset-3"
            data-testid="coach-sidebar-help"
          >
            <CircleHelp className="size-4" aria-hidden />
            Aide
          </StandaloneDocumentLink>
        </nav>
        <div className="mt-8 space-y-2">
          {user?.id ? (
            <Link
              to="/coach/clients/$athleteId"
              params={{ athleteId: user.id }}
              className="flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent focus-visible:outline-3 focus-visible:outline-offset-3"
              data-testid="coach-sidebar-self"
            >
              <UserRound className="size-4 shrink-0" aria-hidden />
              Mon profil sportif
            </Link>
          ) : null}
          <Button variant="soft" size="sm" className="w-full rounded-full" asChild>
            <Link to="/app">Vue athlète</Link>
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={handleSignOut}>
            <LogOut className="size-4" />
            Déconnexion
          </Button>
          <div className="flex justify-center">
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <div className="flex min-h-svh flex-col">
        <header className="flex items-center justify-between border-b border-border bg-background/90 px-4 pb-3 pt-safe-header backdrop-blur md:hidden">
          <BrandLogo compact />
          <div className="flex items-center gap-1">
            <CoachActivityBell />
            <Button variant="soft" size="sm" asChild>
              <Link to="/app">Vue athlète</Link>
            </Button>
            <CoachAccountMenu
              name={profile?.display_name ?? null}
              selfId={user?.id ?? null}
              onSignOut={() => void handleSignOut()}
            />
          </div>
        </header>

        <main
          ref={mainRef}
          id={COACH_MAIN_ID}
          tabIndex={-1}
          className="flex-1 p-4 pb-24 md:p-8 md:pb-8"
        >
          <Outlet />
          <GlobalConfirmDialog />
        </main>
        <CoachBottomNav showAdminNav={showAdminNav} />
      </div>
    </div>
  )
}
