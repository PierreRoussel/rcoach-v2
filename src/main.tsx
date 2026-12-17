import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'

import { RouteErrorFallback } from '@/components/app/RouteErrorFallback'
import { ThemeProvider } from '@/design-system'
import { AuthProvider } from '@/lib/nhost/AuthProvider'
import { queryClient } from '@/lib/query-client'
import { resolveViewTransitionTypes } from '@/lib/router/view-transition-types'
import { installViewTransitionErrorGuard } from '@/lib/router/view-transition-guard'
import { routeTree as routeTreeAndroid } from '@/routeTree.android.gen'
import { routeTree as routeTreeWeb } from '@/routeTree.gen'

const routeTree = (
  import.meta.env.VITE_BUILD_TARGET === 'android' ? routeTreeAndroid : routeTreeWeb
) as typeof routeTreeWeb

import './index.css'
import { installSchemaFallbackReprobe } from '@/lib/graphql/schema-fallback-reprobe'
import { removeStaticHeadDefaults } from '@/lib/seo/static-head'

installSchemaFallbackReprobe()
// Avant le premier rendu : les balises SEO statiques (index.html ou page prérendue servie
// en repli SPA) ne doivent pas doubler celles de PageMeta — ni attribuer le canonical de
// l’accueil à une autre route.
removeStaticHeadDefaults(document.head)

const isAndroidShell = import.meta.env.VITE_BUILD_TARGET === 'android'

if (!isAndroidShell) {
  installViewTransitionErrorGuard()
}

const router = createRouter({
  routeTree,
  context: {},
  defaultErrorComponent: RouteErrorFallback,
  // Routes découpées : précharger le chunk au survol / appui sur un lien.
  defaultPreload: 'intent',
  // View Transitions API leaves Android WebView stuck on a black frame at boot.
  ...(isAndroidShell
    ? {}
    : {
        defaultViewTransition: {
          types: ({ fromLocation, toLocation }) =>
            resolveViewTransitionTypes(fromLocation?.pathname, toLocation.pathname),
        },
      }),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HelmetProvider>
      <ThemeProvider>
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
          </QueryClientProvider>
        </AuthProvider>
      </ThemeProvider>
    </HelmetProvider>
  </StrictMode>,
)
