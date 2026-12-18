import { Navigate } from '@tanstack/react-router'

import type { SectionHome } from '@/lib/router/section-not-found-redirect'

export function RootNotFoundRedirect() {
  const to: SectionHome =
    import.meta.env.VITE_BUILD_TARGET === 'android' ? '/app' : '/'

  return <Navigate to={to} replace />
}
