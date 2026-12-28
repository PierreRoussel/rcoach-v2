import { useMyCoaches } from '@/hooks/useCoachInvitations'
import {
  ADAPTIVE_MAX_STEP_KCAL,
  type AdaptiveCalorieTarget,
} from '@/lib/goals/adaptive-calorie-target'
import { formatCalories } from '@/lib/nutrition/nutrient-math'

type AdaptiveProposalNotesProps = {
  proposal: Extract<AdaptiveCalorieTarget, { status: 'aligned' | 'suggest' }>
}

/** Limites d'une proposition de cible : borne hebdomadaire, plancher, fiabilité, avis du coach. */
export function AdaptiveProposalNotes({ proposal }: AdaptiveProposalNotesProps) {
  const { data: coaches = [] } = useMyCoaches()
  return (
    <>
      {proposal.capped ? (
        <p className="text-xs text-muted-foreground">
          Chaque ajustement est limité (au plus {ADAPTIVE_MAX_STEP_KCAL} kcal ou 10 % par
          semaine) : la cible visée est d’environ {formatCalories(proposal.idealCalories)}
          {'\u00a0'}kcal.
        </p>
      ) : null}
      {proposal.floored ? (
        <p className="text-xs text-muted-foreground">
          RCoach ne propose jamais moins de {formatCalories(proposal.floorKcal)}
          {'\u00a0'}kcal par jour.
        </p>
      ) : null}
      {proposal.observation.confidence === 'low' ? (
        <p className="text-xs text-muted-foreground">
          Estimation peu fiable : des pesées plus régulières l’affineront.
        </p>
      ) : null}
      {coaches.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Vous êtes suivi par un coach : parlez-lui de cette proposition avant de l’accepter.
        </p>
      ) : null}
    </>
  )
}
