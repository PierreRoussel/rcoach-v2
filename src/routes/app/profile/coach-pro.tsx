import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { CoachProfileEditor } from '@/components/coach-onboarding/CoachProfileEditor'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/design-system'

export const Route = createFileRoute('/app/profile/coach-pro')({
  component: CoachProProfilePage,
})

/** Réglages → Espace coach → Profil pro : réponses de l'onboarding, éditables. */
function CoachProProfilePage() {
  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-start gap-3">
        <Button variant="soft" size="icon" className="shrink-0" asChild>
          <Link to="/app/profile/settings" aria-label="Retour aux réglages">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        </Button>
        <PageHeader
          eyebrow="Espace coach"
          title="Profil pro"
          description="Ce que vos clients voient de vous, et ce qui adapte votre dashboard."
        />
      </div>
      <CoachProfileEditor />
    </div>
  )
}
