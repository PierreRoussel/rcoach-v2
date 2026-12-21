import { Navigate } from '@tanstack/react-router'

import { MarketingNotFoundPage } from '@/components/marketing/MarketingNotFoundPage'

/**
 * URL inconnue hors `/app` et `/coach` : page 404 du site public sur le web
 * (prérendue en `404.html`, servie avec le statut 404), retour à l'app sur Android.
 */
export function RootNotFound() {
  if (import.meta.env.VITE_BUILD_TARGET === 'android') {
    return <Navigate to="/app" replace />
  }

  return <MarketingNotFoundPage />
}
