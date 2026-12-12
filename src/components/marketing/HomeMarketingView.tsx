import { FeatureDetailCard } from '@/components/marketing/FeatureDetailCard'
import { FeatureSpotlightSection } from '@/components/marketing/FeatureSpotlightSection'
import { FreePremiumOverview } from '@/components/marketing/FreePremiumOverview'
import { HomeValueProps } from '@/components/marketing/HomeValueProps'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingCta } from '@/components/marketing/MarketingCta'
import { MarketingFaq } from '@/components/marketing/MarketingFaq'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { ProductScreensSection } from '@/components/marketing/ProductScreensSection'
import { HOME_PAGE } from '@/content/marketing/pages'
import { PAGE_FEATURE_IDS, getFeaturesByIds } from '@/content/marketing/features-catalog'
import { AnimateIn, StaggerGroup } from '@/design-system'
import { PageMeta } from '@/lib/seo/PageMeta'
import { faqPageJsonLd, organizationJsonLd, softwareApplicationJsonLd } from '@/lib/seo/json-ld'

export function HomeMarketingView() {
  const page = HOME_PAGE
  const premiumHighlights = getFeaturesByIds(PAGE_FEATURE_IDS.premium.slice(0, 6))
  const jsonLd = [
    softwareApplicationJsonLd(),
    organizationJsonLd(),
    ...(page.faq?.length ? [faqPageJsonLd(page.faq)] : []),
  ]

  return (
    <>
      <PageMeta title={page.title} description={page.metaDescription} path={page.path} />
      <JsonLdScript data={jsonLd} />

      <MarketingHero
        variant="product"
        badge={page.badge}
        headline={page.headline}
        headlineHighlight={page.headlineHighlight}
        headlineAfter={page.headlineAfter}
        description={page.description}
        ctaLabel={page.ctaLabel ?? 'Créer un compte'}
        ctaTo="/auth/register"
      />

      <HomeValueProps />

      <ProductScreensSection />

      <FeatureSpotlightSection
        eyebrow="Entraînement & diète"
        title="Musculation et nutrition dans la même app"
        description="Un carnet de séance sérieux, un journal alimentaire simple, et des objectifs qui restent visibles."
        featureIds={PAGE_FEATURE_IDS.home}
        linkTo="/fonctionnalites"
        linkLabel="Voir toutes les fonctionnalités"
      />

      <section className="bg-bg py-16 md:py-24">
        <div className="mx-auto max-w-6xl px-5">
          <AnimateIn>
            <MarketingSectionHeader
              eyebrow="Premium"
              title="Quand l’historique et les stats comptent"
              description="Historique illimité, stats détaillées, suggestions de charge et conseils nutrition — pour ceux qui s’entraînent chaque semaine."
              align="center"
              className="mb-12"
            />
          </AnimateIn>
          <StaggerGroup
            baseDelay={80}
            staggerMs={70}
            className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            {premiumHighlights.map((feature) => (
              <FeatureDetailCard key={feature.id} feature={feature} variant="compact" />
            ))}
          </StaggerGroup>
        </div>
      </section>

      <FreePremiumOverview />

      {page.faq?.length ? <MarketingFaq items={page.faq} id="faq" /> : null}

      <MarketingCta />
    </>
  )
}
