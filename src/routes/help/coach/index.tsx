import { createFileRoute } from '@tanstack/react-router'

import { HelpAudienceIndex } from '@/components/help/HelpAudienceIndex'

export const Route = createFileRoute('/help/coach/')({
  component: HelpCoachIndexPage,
})

function HelpCoachIndexPage() {
  return (
    <HelpAudienceIndex
      audience="coach"
      title="Aide de l’espace coach RCoach"
      description="Guides pas à pas de l’espace coach RCoach : inviter vos clients, partager les données, créer modèles et programmes, prescrire et suivre la progression."
      intro="Tout ce qu’il faut pour suivre vos clients avec RCoach, écran par écran : des étapes numérotées, des astuces et les réponses aux questions les plus fréquentes."
      contactSubject="Aide espace coach RCoach"
    />
  )
}
