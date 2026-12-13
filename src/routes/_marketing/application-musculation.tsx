import { createFileRoute, Link } from '@tanstack/react-router'

import { ThematicMarketingView } from '@/components/marketing/ThematicMarketingView'
import { AEO_HOWTOS } from '@/content/marketing/aeo'
import { MUSCULATION_PAGE } from '@/content/marketing/pages'
import { PAGE_FEATURE_GROUPS } from '@/content/marketing/features-catalog'

export const Route = createFileRoute('/_marketing/application-musculation')({
  component: MusculationPage,
})

function MusculationPage() {
  const workoutHowTo = AEO_HOWTOS.filter((item) => item.id === 'log-workout')

  return (
    <>
    <ThematicMarketingView
      page={MUSCULATION_PAGE}
      primaryFeatureIds={PAGE_FEATURE_GROUPS.musculation.free}
      premiumFeatureIds={PAGE_FEATURE_GROUPS.musculation.premium}
      primarySectionTitle="Tout pour suivre et progresser en musculation"
      primarySectionDescription="Du planning à la séance active, en passant par les records et la bibliothèque d’exercices."
      premiumSectionTitle="Premium musculation : sans limites"
      premiumSectionDescription="Historique illimité, stats avancées, modèles et programmes sans plafond, suggestions de charge illimitées."
      howTos={workoutHowTo}
      keywords="app musculation gratuite, suivi séances, carnet de salle, logger sport, RCoach"
    />
    <section className="border-t border-line bg-surface2/30 py-10">
      <div className="mx-auto max-w-6xl px-5 text-center">
        <p className="text-sm text-text2">
          Pas encore de modèle en tête ?{' '}
          <Link
            to="/generateur-entrainement"
            className="font-semibold text-brand-accent no-underline"
          >
            Utiliser le générateur d’entraînement gratuit
          </Link>
        </p>
      </div>
    </section>
    </>
  )
}
