import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { AffiliateEarningsSimulator } from '@/components/affiliate/AffiliateEarningsSimulator'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/design-system'

export const Route = createFileRoute('/app/profile/parrainage')({
  component: ReferralSimulatorPage,
})

/** Réglages → Parrainage : simulateur de gains (le programme n'est pas encore actif). */
function ReferralSimulatorPage() {
  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-start gap-3">
        <Button variant="soft" size="icon" className="shrink-0" asChild>
          <Link to="/app/profile/settings" aria-label="Retour aux réglages">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        </Button>
        <PageHeader
          eyebrow="Parrainage"
          title="Simulez vos gains"
          description="Ce que le parrainage peut vous rapporter, en tant que coach ou athlète."
        />
      </div>
      <AffiliateEarningsSimulator />
    </div>
  )
}
