import { AeoUseCasesSection } from '@/components/marketing/AeoUseCasesSection'
import { FreePremiumOverview } from '@/components/marketing/FreePremiumOverview'
import { HomeValueProps } from '@/components/marketing/HomeValueProps'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingCta } from '@/components/marketing/MarketingCta'
import { MarketingFaq } from '@/components/marketing/MarketingFaq'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { ProductScreensSection } from '@/components/marketing/ProductScreensSection'
import { SocialProof } from '@/components/marketing/SocialProof'
import { SimpleTrackerComparison } from '@/components/marketing/SimpleTrackerComparison'
import { AEO_HOWTOS } from '@/content/marketing/aeo'
import { HOME_PAGE } from '@/content/marketing/pages'
import { PageMeta } from '@/lib/seo/PageMeta'
import {
  faqPageJsonLd,
  howToJsonLd,
  organizationJsonLd,
  softwareApplicationJsonLd,
} from '@/lib/seo/json-ld'

const HOME_AEO_KEYWORDS =
  'app gratuite macros, noter calories, suivi poids, objectif perte de poids, carnet musculation, suivi séances, RCoach'

/**
 * Parcours conversion court : promesse → intents AEO → preuve → comparaison → tarif → FAQ → CTA.
 * Catalogue features complet reste sur /fonctionnalites.
 */
export function HomeMarketingView() {
  const page = HOME_PAGE
  const jsonLd = [
    softwareApplicationJsonLd(),
    organizationJsonLd(),
    ...AEO_HOWTOS.map((howto) => howToJsonLd(howto)),
    ...(page.faq?.length ? [faqPageJsonLd(page.faq)] : []),
  ]

  return (
    <>
      <PageMeta
        title={page.title}
        description={page.metaDescription}
        path={page.path}
        keywords={HOME_AEO_KEYWORDS}
      />
      <JsonLdScript data={jsonLd} />

      <MarketingHero
        variant="product"
        badge={page.badge}
        headline={page.headline}
        headlineHighlight={page.headlineHighlight}
        headlineAfter={page.headlineAfter}
        description={page.description}
        ctaLabel={page.ctaLabel ?? 'Commencer gratuitement'}
        ctaTo="/auth/register"
        socialProof={<SocialProof className="mt-5" />}
      />

      <HomeValueProps />

      <AeoUseCasesSection />

      <ProductScreensSection />

      <SimpleTrackerComparison />

      <FreePremiumOverview />

      {page.faq?.length ? <MarketingFaq items={page.faq} id="faq" /> : null}

      <MarketingCta
        title="Prêt à noter la prochaine séance ?"
        description="Créez un compte en 30 secondes, ou installez l’app Android. Gratuit pour démarrer — sans carte."
        ctaLabel="Commencer gratuitement"
      />
    </>
  )
}
