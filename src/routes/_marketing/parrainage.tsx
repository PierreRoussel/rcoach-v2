import { createFileRoute } from '@tanstack/react-router'

import { AffiliateEarningsSimulator } from '@/components/affiliate/AffiliateEarningsSimulator'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { PageMeta } from '@/lib/seo/PageMeta'

export const Route = createFileRoute('/_marketing/parrainage')({
  component: ReferralPage,
})

function ReferralPage() {
  return (
    <>
      <PageMeta
        title="Parrainage RCoach : simulez vos gains"
        description="Coach ou athlète, estimez ce que vous rapporte le parrainage RCoach : commission sur vos clients Premium, mois Coach Pro et Premium offerts."
        path="/parrainage"
      />
      <MarketingHero
        variant="centered"
        eyebrow="Parrainage"
        headline="Combien vous rapporte le parrainage ?"
        description="Coachs : touchez une commission quand vos clients passent Premium. Athlètes : gagnez des mois Premium en invitant vos amis."
        ctaLabel="Créer mon compte"
        ctaTo="/auth/register"
      />
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <AffiliateEarningsSimulator />
      </section>
    </>
  )
}
