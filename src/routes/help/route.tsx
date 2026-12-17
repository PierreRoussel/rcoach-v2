import { createFileRoute, Outlet } from '@tanstack/react-router'

import { MarketingShell } from '@/components/marketing/MarketingShell'

/**
 * Centre d'aide (`/help`, `/help/coach/*`, `/help/athlete/*`) : navigation et pied de page du site
 * public, comme les pages marketing. « Retour à l'app » (AppReturnNav, `?from=app`)
 * reste affiché par chaque page. Hors du shell Android (motif `^help$`).
 */
export const Route = createFileRoute('/help')({
  component: HelpLayout,
})

function HelpLayout() {
  return (
    <MarketingShell>
      <Outlet />
    </MarketingShell>
  )
}
