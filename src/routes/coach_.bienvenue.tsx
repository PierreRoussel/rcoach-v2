import { createFileRoute } from '@tanstack/react-router'

import { CoachOnboardingFlow } from '@/components/coach-onboarding/CoachOnboardingFlow'
import { requireCoachWelcome } from '@/lib/auth/guards'
import { PageMeta } from '@/lib/seo/PageMeta'

/** Onboarding coach : plein écran, hors layout ERP (`coach_` = route non imbriquée). */
export const Route = createFileRoute('/coach_/bienvenue')({
  beforeLoad: requireCoachWelcome,
  component: CoachWelcomePage,
})

function CoachWelcomePage() {
  return (
    <>
      <PageMeta
        title="Bienvenue dans votre espace coach"
        description="Configurez votre espace coach RCoach en une minute."
        path="/coach/bienvenue"
        noIndex
      />
      <CoachOnboardingFlow />
    </>
  )
}
