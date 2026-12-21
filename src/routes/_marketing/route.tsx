import { Capacitor } from '@capacitor/core'
import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'

import { MarketingShell } from '@/components/marketing/MarketingShell'
import { MarketingNotFoundPage } from '@/components/marketing/MarketingNotFoundPage'

export const Route = createFileRoute('/_marketing')({
  beforeLoad: () => {
    if (Capacitor.isNativePlatform()) {
      throw redirect({ to: '/app', replace: true })
    }
  },
  component: MarketingLayout,
  notFoundComponent: MarketingNotFoundPage,
})

function MarketingLayout() {
  return (
    <MarketingShell>
      <Outlet />
    </MarketingShell>
  )
}
