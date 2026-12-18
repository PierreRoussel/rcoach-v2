import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'

import { CalculatorDisclaimer } from '@/components/marketing/calculators/CalculatorDisclaimer'
import { CalculatorMethodSection } from '@/components/marketing/calculators/CalculatorMethodSection'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingCta } from '@/components/marketing/MarketingCta'
import { MarketingFaq } from '@/components/marketing/MarketingFaq'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import type { CalculatorToolContent } from '@/content/marketing/calculators'
import { PageMeta } from '@/lib/seo/PageMeta'
import {
  breadcrumbJsonLd,
  calculatorWebApplicationJsonLd,
  faqPageJsonLd,
  howToJsonLd,
  organizationJsonLd,
} from '@/lib/seo/json-ld'
import { Button } from '@/components/ui/button'

type CalculatorToolPageProps = {
  tool: CalculatorToolContent
  children: ReactNode
}

export function CalculatorToolPage({ tool, children }: CalculatorToolPageProps) {
  const jsonLd = [
    organizationJsonLd(),
    calculatorWebApplicationJsonLd({
      name: tool.title,
      description: tool.metaDescription,
      path: tool.path,
    }),
    breadcrumbJsonLd([
      { name: 'Accueil', path: '/' },
      { name: 'Outils', path: '/outils' },
      { name: tool.headline, path: tool.path },
    ]),
    howToJsonLd(tool.howTo),
    faqPageJsonLd(tool.faq),
  ]

  return (
    <>
      <PageMeta
        title={tool.title}
        description={tool.metaDescription}
        path={tool.path}
        keywords={tool.keywords}
      />
      <JsonLdScript data={jsonLd} />

      <MarketingHero
        variant="centered"
        eyebrow={tool.eyebrow}
        headline={tool.headline}
        description={tool.description}
        ctaLabel="Créer un compte gratuit"
        secondaryCtaLabel="Tous les outils"
        secondaryCtaTo="/outils"
        showPlayStore={false}
      />

      <section className="mx-auto max-w-3xl px-5 pb-12">
        <MarketingReveal>
          <div className="rounded-[20px] bg-surface p-5 md:p-6">{children}</div>
        </MarketingReveal>
        <div className="mt-6">
          <CalculatorDisclaimer />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="tonal" size="default" className="h-12" asChild>
            <Link to="/outils">Retour aux outils</Link>
          </Button>
          <Button variant="tonal" size="default" className="h-12" asChild>
            <Link to="/application-nutrition">App nutrition RCoach</Link>
          </Button>
        </div>
      </section>

      <CalculatorMethodSection tool={tool} />

      <MarketingFaq items={tool.faq} />
      <MarketingCta
        title="Enregistrer vos objectifs dans RCoach"
        description="Suivez poids, macros et DEJ personnalisée dans l’app — gratuit pour démarrer."
        ctaLabel="Créer un compte"
        showPlayStore
      />
    </>
  )
}