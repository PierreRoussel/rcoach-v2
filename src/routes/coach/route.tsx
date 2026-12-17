import { createFileRoute, Link, Navigate, Outlet, useNavigate } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import { BrandLogo, CoachBottomNav, ThemeToggle } from '@/design-system'
import { requireCoachProfile } from '@/lib/auth/guards'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { signOutAndClearLocalData } from '@/lib/auth/sign-out'
import { confirmSignOutWithActiveWorkout } from '@/lib/workout/replace-active-workout'
import { GlobalConfirmDialog } from '@/components/ui/GlobalConfirmDialog'
import { queryClient } from '@/lib/query-client'
import { COACH_LANDING_PATH, resolveCoachAccess } from '@/lib/coach/coach-access'
import { isAdminProfile } from '@/lib/profile/roles'
import { useMyProfile } from '@/hooks/useProfile'
import { PageMeta } from '@/lib/seo/PageMeta'
import { createSectionNotFoundRedirect } from '@/lib/router/section-not-found-redirect'
import { CircleHelp } from 'lucide-react'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { StandaloneDocumentLink } from '@/components/legal/StandaloneDocumentLink'
import { COACH_HELP_PATH } from '@/lib/help/help-meta'

export const Route = createFileRoute('/coach')({
  beforeLoad: ({ search }) => requireCoachProfile({ search }),
  component: CoachLayout,
  notFoundComponent: createSectionNotFoundRedirect('/coach'),
})

function CoachLayout() {
  const { nhost, isAuthenticated, isLoading: authLoading } = useAuth()
  const navigate = useNavigate()
  const { data: profile, isLoading: profileLoading } = useMyProfile()

  async function handleSignOut() {
    if (!(await confirmSignOutWithActiveWorkout())) return
    await signOutAndClearLocalData({ nhost, queryClient })
    await navigate({ to: '/auth/login' })
  }

  const access = resolveCoachAccess({
    isAuthenticated,
    profile,
    isLoading: authLoading || profileLoading,
  })
  const showAdminNav = isAdminProfile(profile)

  if (access === 'loading') {
    return <div className="min-h-svh bg-background" aria-busy="true" />
  }
  if (access === 'landing') {
    return <Navigate to={COACH_LANDING_PATH} replace />
  }

  return (
    <div className="min-h-svh bg-background md:grid md:grid-cols-[260px_1fr]">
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
        <nav className="space-y-1 text-sm">
          <Link
            to="/coach"
            className="block rounded-xl px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent"
            activeOptions={{ exact: true }}
            activeProps={{
              className:
                'block rounded-xl bg-sidebar-accent px-3 py-2 font-semibold text-sidebar-primary',
            }}
          >
            Dashboard
          </Link>
          <Link
            to="/coach/clients"
            className="block rounded-xl px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent"
            activeProps={{
              className:
                'block rounded-xl bg-sidebar-accent px-3 py-2 font-semibold text-sidebar-primary',
            }}
          >
            Clients
          </Link>
          <Link
            to="/coach/programs"
            className="block rounded-xl px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent"
            activeProps={{
              className:
                'block rounded-xl bg-sidebar-accent px-3 py-2 font-semibold text-sidebar-primary',
            }}
          >
            Programmes
          </Link>
          <Link
            to="/coach/analytics"
            className="block rounded-xl px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent"
            activeProps={{
              className:
                'block rounded-xl bg-sidebar-accent px-3 py-2 font-semibold text-sidebar-primary',
            }}
          >
            Analytics
          </Link>
          {showAdminNav ? (
            <Link
              to="/coach/admin"
              className="block rounded-xl px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent"
              activeProps={{
                className:
                  'block rounded-xl bg-sidebar-accent px-3 py-2 font-semibold text-sidebar-primary',
              }}
            >
              Dashboard admin
            </Link>
          ) : null}
          {showAdminNav ? (
            <Link
              to="/coach/validate-product-renames"
              className="block rounded-xl px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent"
              activeProps={{
                className:
                  'block rounded-xl bg-sidebar-accent px-3 py-2 font-semibold text-sidebar-primary',
              }}
            >
              Renommages produit
            </Link>
          ) : null}
          <StandaloneDocumentLink
            path={COACH_HELP_PATH}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sidebar-foreground hover:bg-sidebar-accent"
            data-testid="coach-sidebar-help"
          >
            <CircleHelp className="size-4" aria-hidden />
            Aide
          </StandaloneDocumentLink>
        </nav>
        <div className="mt-8 space-y-2">
          <Button variant="soft" size="sm" className="w-full rounded-full" asChild>
            <Link to="/app">Vue athlète</Link>
          </Button>
          <Button variant="ghost" size="sm" className="w-full" onClick={handleSignOut}>
            Deconnexion
          </Button>
        </div>
      </aside>

      <div className="flex min-h-svh flex-col">
        <header className="flex items-center justify-between border-b border-border bg-background/90 px-4 pb-3 pt-safe-header backdrop-blur md:hidden">
          <BrandLogo compact />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <CoachHelpLink label="centre d’aide coach" />
            <Button variant="soft" size="sm" asChild>
              <Link to="/app">App</Link>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 pb-24 md:p-8 md:pb-8">
          <div className="mb-6 hidden items-center justify-end gap-2 md:flex">
            <ThemeToggle />
          </div>
          <Outlet />
          <GlobalConfirmDialog />
        </main>
        <CoachBottomNav showAdminNav={showAdminNav} />
      </div>
    </div>
  )
}
