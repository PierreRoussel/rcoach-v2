import { Link } from '@tanstack/react-router'
import { ArrowRight, X } from 'lucide-react'
import { useState } from 'react'

import { NextStepsList } from '@/components/coach-onboarding/NextStepsList'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SegmentedProgress } from '@/design-system'
import { useCoachPrograms } from '@/hooks/useCoach'
import { useMyCoachProfile } from '@/hooks/useCoachProfile'
import { useDismissibleTip } from '@/hooks/useDismissibleTip'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import { COACH_WELCOME_PATH } from '@/lib/coach/coach-access'
import {
  bannerDismissKey,
  dashboardNextSteps,
  hasAssignedClientProgram,
  hasBuiltClientProgram,
  nextStepsProgress,
  remainingStepsLabel,
  shouldShowCoachNextSteps,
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

/**
 * « Pour bien démarrer » : les 3 étapes de l'écran de fin, cochées d'après les données
 * réelles, affichées jusqu'au premier programme assigné (masquable).
 */
export function CoachNextStepsCard({
  invited,
  loading: portfolioLoading,
}: {
  /** Au moins un client actif ou une invitation en attente. */
  invited: boolean
  loading: boolean
}) {
  const { user } = useAuth()
  const tip = useDismissibleTip('coach-next-steps')
  const { data: row, isLoading: rowLoading } = useMyCoachProfile()
  const programsQuery = useCoachPrograms()
  const templatesQuery = useWorkoutTemplates({ scope: 'coach' })
  const hasAssignedProgram = hasAssignedClientProgram(programsQuery.data ?? [], user?.id)
  const loading =
    portfolioLoading || rowLoading || programsQuery.isLoading || templatesQuery.isLoading

  if (
    programsQuery.isError ||
    !shouldShowCoachNextSteps({ loading, dismissed: !tip.visible, hasAssignedProgram })
  ) {
    return null
  }

  const steps = dashboardNextSteps(row, {
    invited,
    hasTemplate: (templatesQuery.data?.length ?? 0) > 0,
    hasProgram: hasBuiltClientProgram(programsQuery.data ?? [], user?.id),
    hasAssignedProgram,
  })
  const progress = nextStepsProgress(steps)
  const doneCount = progress.done

  return (
    <Card className="gap-1 rounded-[20px] border-0 p-5" data-testid="coach-dashboard-next-steps">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold">Pour bien démarrer</h2>
          <p className="text-sm text-text2">
            {doneCount === 0
              ? 'Trois étapes pour lancer votre espace coach.'
              : remainingStepsLabel(steps.length - doneCount, steps.length)}
          </p>
        </div>
        <CoachHelpLink slug="demarrer" label="démarrer avec l’espace coach" />
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 bg-transparent"
          onClick={tip.dismiss}
          aria-label="Masquer « Pour bien démarrer »"
        >
          <X className="size-4" aria-hidden />
        </Button>
      </div>
      {/* Pas de barre vide à 0 % (rule 36) : elle apparaît avec la première étape faite. */}
      {progress.done > 0 ? (
        <SegmentedProgress
          total={progress.total}
          filled={progress.done}
          label="Avancement du démarrage"
          valueText={progress.label}
          className="mt-3"
        />
      ) : null}
      <NextStepsList
        steps={steps}
        linked
        tone="surface2"
        className="mt-4"
        renderAside={(step) =>
          step.helpSlug && !step.done ? (
            <CoachHelpLink slug={step.helpSlug} label={step.title.toLowerCase()} />
          ) : null
        }
      />
    </Card>
  )
}
