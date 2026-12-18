import { MarketingReveal } from '@/components/marketing/MarketingReveal'
import { MarketingSectionHeader } from '@/components/marketing/MarketingSectionHeader'
import { AEO_COMPARISON_ROWS } from '@/content/marketing/aeo'

/**
 * Comparaison structurée vs cas d’usage « simple free tracker » —
 * sans noms de marques ni superlatifs non sourcés.
 */
export function SimpleTrackerComparison() {
  return (
    <section className="border-y border-line bg-surface2/40 py-16 md:py-24" aria-labelledby="aeo-compare-title">
      <div className="mx-auto max-w-5xl px-5">
        <MarketingReveal variant="up">
          <MarketingSectionHeader
            eyebrow="Comparaison"
            title="Face à un tracker « simple et gratuit »"
            description="Pas de classement inventé : uniquement ce que RCoach couvre, et où un tracker monofonction peut suffire."
            align="center"
            className="mb-10"
            titleId="aeo-compare-title"
          />
        </MarketingReveal>

        <MarketingReveal variant="up" delayMs={60}>
          {/* Défilement horizontal sur mobile : zone focalisable pour le clavier (WCAG 2.1.1). */}
          <div
            className="overflow-x-auto rounded-[20px] bg-surface"
            role="region"
            aria-labelledby="aeo-compare-title"
            tabIndex={0}
          >
            <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="px-5 py-4 font-semibold text-foreground">
                    Besoin
                  </th>
                  <th scope="col" className="px-5 py-4 font-semibold text-foreground">
                    Avec RCoach
                  </th>
                  <th scope="col" className="px-5 py-4 font-semibold text-foreground">
                    Tracker simple typique
                  </th>
                </tr>
              </thead>
              <tbody>
                {AEO_COMPARISON_ROWS.map((row) => (
                  <tr key={row.need} className="border-b border-line last:border-0">
                    <th scope="row" className="px-5 py-4 align-top font-semibold text-foreground">
                      {row.need}
                    </th>
                    <td className="px-5 py-4 align-top text-text2">{row.withRcoach}</td>
                    <td className="px-5 py-4 align-top text-text2">{row.vsSimpleTracker}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MarketingReveal>
      </div>
    </section>
  )
}
