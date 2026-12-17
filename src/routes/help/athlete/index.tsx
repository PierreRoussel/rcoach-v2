import { createFileRoute } from '@tanstack/react-router'

import { HelpAudienceIndex } from '@/components/help/HelpAudienceIndex'

export const Route = createFileRoute('/help/athlete/')({
  component: HelpAthleteIndexPage,
})

function HelpAthleteIndexPage() {
  return (
    <HelpAudienceIndex
      audience="athlete"
      title="Aide de l’application RCoach"
      description="Guides pas à pas de l’application RCoach : objectifs, journal alimentaire, scan de code-barres, séance active, records, montre Wear OS, coach et compte."
      intro="Prendre en main RCoach côté athlète, écran par écran : objectifs, repas, séances, records, montre, coach et compte. Des étapes numérotées et les réponses aux questions fréquentes."
      contactSubject="Aide application RCoach"
    />
  )
}
