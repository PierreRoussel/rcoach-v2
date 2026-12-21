import { Link } from '@tanstack/react-router'

import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { AEO_USE_CASES } from '@/content/marketing/aeo'

/**
 * Réponses visibles aux intents AEO (macros / poids / séances).
 * Texte citable, Obsidienne — pas de badges flottants ni look « purple AI ».
 */
export function AeoUseCasesSection() {
  return (
    <section className="bg-bg py-16 md:py-24" aria-labelledby="aeo-use-cases-title">
      <div className="mx-auto max-w-6xl px-5">
        <MarketingReveal variant="up">
          <MarketingSectionHeader
            eyebrow="En pratique"
            title="Une app simple pour macros, poids et séances"
            description="Réponses directes : ce que RCoach fait gratuitement — et ce qui reste Premium."
            align="center"
            className="mb-12"
            titleId="aeo-use-cases-title"
          />
        </MarketingReveal>

        <div className="grid gap-5 md:grid-cols-3">
          {AEO_USE_CASES.map((useCase, index) => (
            <MarketingReveal key={useCase.id} variant="up" delayMs={index * 70}>
              <article className="flex h-full flex-col rounded-[20px] bg-surface p-6 md:p-7">
                <h3 className="font-display text-lg font-bold tracking-tight text-foreground">
                  {useCase.title}
                </h3>
                <p className="mt-3 flex-1 text-base leading-relaxed text-text2">{useCase.answer}</p>
                <Link
                  to={useCase.href}
                  className="mt-5 text-base font-semibold text-brand-accent underline-offset-2 hover:underline"
                >
                  {useCase.hrefLabel}
                </Link>
              </article>
            </MarketingReveal>
          ))}
        </div>
      </div>
    </section>
  )
}
