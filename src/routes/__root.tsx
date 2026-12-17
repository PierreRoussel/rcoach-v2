import { Capacitor } from '@capacitor/core'
import { createRootRoute, Outlet, redirect } from '@tanstack/react-router'

import { AndroidBackNavigation } from '@/components/app/AndroidBackNavigation'
import { NativeSafeAreaSetup } from '@/components/app/NativeSafeAreaSetup'
import { AuthQuerySync } from '@/components/auth/AuthQuerySync'
import { PostLoginCatalogImportEffect } from '@/components/auth/PostLoginCatalogImportEffect'
import { OAuthCallbackListener } from '@/components/auth/OAuthCallbackListener'
import { Toaster } from '@/components/ui/sonner'
import { RootNotFoundRedirect } from '@/lib/router/section-not-found-redirect'

/** Sous la barre d'état Android (edge-to-edge). */
const TOAST_TOP_OFFSET =
  'calc(var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 12px)'

function RootLayout() {
  return (
    <div className="min-h-svh bg-background font-body text-foreground">
      <AuthQuerySync />
      <PostLoginCatalogImportEffect />
      <NativeSafeAreaSetup />
      <AndroidBackNavigation />
      <OAuthCallbackListener />
      <Outlet />
      {/* Toaster unique (athlète, coach, public) : `toast()` fonctionne partout. */}
      <Toaster
        position="top-center"
        offset={{ top: TOAST_TOP_OFFSET }}
        mobileOffset={{ top: TOAST_TOP_OFFSET }}
      />
    </div>
  )
}

export const Route = createRootRoute({
  beforeLoad: ({ location }) => {
    if (
      Capacitor.isNativePlatform() &&
      (location.pathname === '/' || location.pathname === '/index.html')
    ) {
      throw redirect({ to: '/app', replace: true })
    }
  },
  component: RootLayout,
  notFoundComponent: RootNotFoundRedirect,
})
