import { Link } from '@tanstack/react-router'

import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingCta } from '@/components/marketing/MarketingCta'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { CALCULATORS_HUB, CALCULATOR_TOOLS } from '@/content/marketing/calculators'
import { PageMeta } from '@/lib/seo/PageMeta'
import { breadcrumbJsonLd, organizationJsonLd } from '@/lib/seo/json-ld'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export function CalculatorsHubView() {
  const jsonLd = [
    organizationJsonLd(),
    breadcrumbJsonLd([
      { name: 'Accueil', path: '/' },
      { name: 'Outils', path: CALCULATORS_HUB.path },
    ]),
  ]

  return (
    <>
      <PageMeta
        title={CALCULATORS_HUB.title}
        description={CALCULATORS_HUB.metaDescription}
        path={CALCULATORS_HUB.path}
        keywords={CALCULATORS_HUB.keywords}
      />
      <JsonLdScript data={jsonLd} />

      <MarketingHero
        variant="centered"
        eyebrow={CALCULATORS_HUB.eyebrow}
        headline={CALCULATORS_HUB.headline}
        description={CALCULATORS_HUB.description}
        ctaLabel="Créer un compte gratuit"
        secondaryCtaLabel="Voir la nutrition"
        secondaryCtaTo="/application-nutrition"
        showPlayStore={false}
      />

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="grid gap-4 md:grid-cols-3">
          {CALCULATOR_TOOLS.map((tool) => (
            <MarketingReveal key={tool.id}>
              <Card className="flex h-full flex-col rounded-[20px] border-0 bg-surface p-5 shadow-none">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
                  {tool.eyebrow}
                </p>
                <h2 className="mt-2 text-base font-bold text-foreground">{tool.headline}</h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-text2">{tool.description}</p>
                <Button variant="tonal" className="mt-6 h-12 w-full" asChild>
                  <Link to={tool.path}>Ouvrir le calculateur</Link>
                </Button>
              </Card>
            </MarketingReveal>
          ))}
        </div>
      </section>

      <MarketingCta
        title="Aller plus loin avec RCoach"
        description="Enregistrez poids, macros et objectifs — le calculateur TDEE in-app s’appuie sur les mêmes formules."
        ctaLabel="Créer un compte"
      />
    </>
  )
}