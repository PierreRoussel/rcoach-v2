// En tête : règle Zod avant le premier `parse` (CSP sans unsafe-eval).
import '@/lib/security/zod-jitless'

import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'

import { RouteErrorFallback } from '@/components/app/RouteErrorFallback'
import { ThemeProvider } from '@/design-system'
import { installClientErrorReporting } from '@/lib/monitoring/client-error-reporter'
import { AuthProvider } from '@/lib/nhost/AuthProvider'
import { queryClient } from '@/lib/query-client'
import {
  preloadInitialRouteChunks,
  waitForPrerenderedRouteChunks,
} from '@/lib/router/preload-initial-route-chunks'
import { resolveViewTransitionTypes } from '@/lib/router/view-transition-types'
import { installViewTransitionErrorGuard } from '@/lib/router/view-transition-guard'
// En mode android, vite.config.ts redirige cet import vers routeTree.android.gen :
// le shell natif n'embarque pas les routes web (blog, aide, marketing).
import { routeTree } from '@/routeTree.gen'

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

// Modèle de la route (`/app/workout/$id`), jamais l'adresse réelle.
installClientErrorReporting(() => router.state.matches.at(-1)?.routeId ?? '')

// Chunks de la page demandée téléchargés pendant les gardes d'auth (et non après).
const initialRouteChunks = preloadInitialRouteChunks(router)

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const rootElement = document.getElementById('root')!

// Page prérendue : le HTML figé reste affiché jusqu'à ce que React puisse rendre la route.
void waitForPrerenderedRouteChunks(rootElement, initialRouteChunks).then(() => {
  createRoot(rootElement).render(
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
})
