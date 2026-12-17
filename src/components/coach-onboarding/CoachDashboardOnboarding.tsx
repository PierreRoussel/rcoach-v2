import { Link } from '@tanstack/react-router'
import { ArrowRight, X } from 'lucide-react'
import { useState } from 'react'

import { NextStepsList } from '@/components/coach-onboarding/NextStepsList'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useMyCoachProfile } from '@/hooks/useCoachProfile'
import { COACH_WELCOME_PATH } from '@/lib/coach/coach-access'
import {
  bannerDismissKey,
  dashboardNextSteps,
  shouldShowCompletionBanner,
} from '@/lib/coach/coach-onboarding'
import { useAuth } from '@/lib/nhost/AuthProvider'

function readDismissed(userId: string | undefined) {
  if (!userId) return false
  try {
    return localStorage.getItem(bannerDismissKey(userId)) === '1'
  } catch {
    return false
  }
}

/** Bandeau discret pour un coach existant sans onboarding terminé (masquable, jamais bloquant). */
export function CoachProfileBanner() {
  const { user } = useAuth()
  const { data: row, isLoading, isError } = useMyCoachProfile()
  const [dismissed, setDismissed] = useState(() => readDismissed(user?.id))

  if (isError || !shouldShowCompletionBanner({ loading: isLoading, row, dismissed })) return null

  function dismiss() {
    setDismissed(true)
    try {
      if (user?.id) localStorage.setItem(bannerDismissKey(user.id), '1')
    } catch {
      // ignore
    }
  }

  return (
    <Card className="flex flex-row items-center gap-3 rounded-[20px] border-0 bg-soft-accent p-4 sm:p-5" data-testid="coach-profile-banner">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-foreground">Complétez votre profil coach (1 min)</p>
        <p className="hidden text-sm text-text2 sm:block">Vos clients verront votre nom pro, et le dashboard s’adapte à votre activité.</p>
      </div>
      <Button variant="tonal" size="sm" className="shrink-0 bg-surface" asChild>
        <Link to={COACH_WELCOME_PATH}>
          Compléter
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Button>
      <Button variant="ghost" size="icon" className="size-11 shrink-0 bg-transparent md:size-9" onClick={dismiss} aria-label="Masquer">
        <X className="size-4" aria-hidden />
      </Button>
    </Card>
  )
}

/** État vide du dashboard : les 3 prochaines étapes de l'écran de fin. */
export function CoachNextStepsCard() {
  const { data: row } = useMyCoachProfile()
  return (
    <Card className="gap-1 rounded-[20px] border-0 p-5" data-testid="coach-dashboard-next-steps">
      <h2 className="text-base font-bold">Pour bien démarrer</h2>
      <p className="text-sm text-text2">Trois étapes pour lancer votre espace coach.</p>
      <NextStepsList steps={dashboardNextSteps(row)} linked className="mt-4" />
    </Card>
  )
}
