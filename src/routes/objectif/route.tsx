import { Capacitor } from '@capacitor/core'
import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'

import { LegalLinksRow } from '@/components/legal/LegalLinksRow'
import { MarketingNotFoundPage } from '@/components/marketing/MarketingNotFoundPage'
import { BrandLogo } from '@/design-system'

/**
 * Landings des campagnes « bonnes résolutions » (lien des shorts / réels) : gabarit épuré,
 * sans navigation du site vitrine, pour garder l'attention sur le simulateur. L'accent est
 * imposé par chaque campagne (`ResolutionCampaignPage`).
 */
export const Route = createFileRoute('/objectif')({
  beforeLoad: () => {
    if (Capacitor.isNativePlatform()) {
      throw redirect({ to: '/app', replace: true })
    }
  },
  component: ResolutionCampaignLayout,
  notFoundComponent: MarketingNotFoundPage,
})

function ResolutionCampaignLayout() {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-md items-center justify-between px-5 pt-[max(16px,env(safe-area-inset-top))] pb-2">
        <Link to="/" aria-label="RCoach, accueil">
          <BrandLogo />
        </Link>
        <Link to="/auth/login" className="inline-flex h-11 items-center px-1 text-sm font-semibold text-text2">
          Se connecter
        </Link>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="mx-auto w-full max-w-md px-5 pt-4 pb-6 text-xs text-text3">
        <LegalLinksRow />
      </footer>
    </div>
  )
}
