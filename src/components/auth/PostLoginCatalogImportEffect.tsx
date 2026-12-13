import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'

import { runPostLoginCatalogImport } from '@/lib/auth/post-login-catalog-import'
import { consumePendingCatalogSlug } from '@/lib/catalog/workout-generator-storage'
import { useAuth } from '@/lib/nhost/AuthProvider'

/**
 * Après connexion / inscription, importe le modèle choisi sur le générateur web.
 */
export function PostLoginCatalogImportEffect() {
  const { nhost, isAuthenticated, isLoading } = useAuth()
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const handledForUserRef = useRef<string | null>(null)

  useEffect(() => {
    if (isLoading || !isAuthenticated) {
      return
    }

    const userId = nhost.getUserSession()?.user?.id
    if (!userId) {
      return
    }

    if (handledForUserRef.current === userId) {
      return
    }

    const slug = consumePendingCatalogSlug()
    if (!slug) {
      handledForUserRef.current = userId
      return
    }

    handledForUserRef.current = userId

    void (async () => {
      const outcome = await runPostLoginCatalogImport(nhost, slug)

      if (outcome.status === 'imported' && pathname !== '/app/sessions') {
        await navigate({ to: '/app/sessions', viewTransition: false })
        return
      }

      if (outcome.status === 'pending_catalog_rpc' && pathname.startsWith('/generateur')) {
        await navigate({ to: '/app/sessions', viewTransition: false })
      }
    })()
  }, [isAuthenticated, isLoading, navigate, nhost, pathname])

  return null
}