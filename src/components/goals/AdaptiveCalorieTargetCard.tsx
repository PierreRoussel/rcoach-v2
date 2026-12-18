import { Link } from '@tanstack/react-router'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Crown, Gauge } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { Pill } from '@/design-system'
import { useMyCoaches } from '@/hooks/useCoachInvitations'
import { useNutritionLogHistory } from '@/hooks/useNutritionStreak'
import { useUpsertNutritionSettings } from '@/hooks/useNutritionSettings'
import { useSubscriptionSummary } from '@/hooks/useSubscription'
import { useUserMeasurements } from '@/hooks/useUserMeasurements'
import {
  ADAPTIVE_MAX_STEP_KCAL,
  ADAPTIVE_WINDOW_DAYS,
  adaptiveCooldownUntil,
  computeAdaptiveCalorieTarget,
  formatWeeklyKg,
  readAdaptiveDecision,
  writeAdaptiveDecision,
  type AdaptiveCalorieTarget,
  type AdaptiveDecision,
} from '@/lib/goals/adaptive-calorie-target'
import type { WeightGoal } from '@/lib/goals/weight-goal'
import { countLabel } from '@/lib/i18n/plural'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { TDEE_CONFIDENCE_LABELS, type WeighInEntry } from '@/lib/nutrition/adaptive-tdee'
import { addDays, toDateKey } from '@/lib/nutrition/dates'
import { formatCalories } from '@/lib/nutrition/nutrient-math'
import type { NutritionSettings } from '@/lib/nutrition/types'

const TITLE = 'Ajuster mon objectif'

type AdaptiveCalorieTargetCardProps = {
  goal: WeightGoal
  weightEntries: WeighInEntry[]
  nutritionSettings: NutritionSettings
}

function kcal(value: number) {
  return `${formatCalories(value)}\u00a0kcal`
}

function goalRateLabel(rateKg: number) {
  return rateKg === 0 ? 'maintien du poids' : formatWeeklyKg(rateKg)
}

function weightTrendSentence(weeklyChangeKg: number) {
  const label = formatWeeklyKg(weeklyChangeKg)
  return label === 'stable'
    ? 'votre poids est resté stable'
    : `votre poids a évolué de ${label.replace(' kg/sem', ' kg par semaine')}`
}

function CardShell({ children, description }: { children: React.ReactNode; description?: string }) {
  return (
    <Card data-testid="adaptive-calorie-target">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="font-display text-base font-black">{TITLE}</CardTitle>
            {description ? <CardDescription>{description}</CardDescription> : null}
          </div>
          <Gauge className="size-5 text-brand-accent" aria-hidden />
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">{children}</CardContent>
    </Card>
  )
}

function Disclaimer() {
  return (
    <p className="text-xs text-muted-foreground">
      Estimation calculée à partir de vos saisies, pas un avis médical.{' '}
      <Link
        to="/help/athlete/$slug"
        params={{ slug: 'demarrer' }}
        className="font-semibold text-brand-accent underline-offset-2 hover:underline"
      >
        Comment c’est calculé
      </Link>
    </p>
  )
}

function CountRow({ label, value, required }: { label: string; value: number; required: number }) {
  const done = value >= required
  return (
    <li className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">
          {Math.min(value, required)} sur {required}
          {done ? ' (fait)' : ''}
        </span>
      </div>
      <Progress value={(Math.min(value, required) / required) * 100} className="h-1.5" aria-hidden />
    </li>
  )
}

function InsufficientState({ result }: { result: Extract<AdaptiveCalorieTarget, { status: 'insufficient' }> }) {
  const missingDays = Math.max(0, result.requiredLoggedDays - result.loggedDays)
  const missingWeighIns = Math.max(0, result.requiredWeighIns - result.weighIns)
  const spanTooShort =
    missingWeighIns === 0 && result.weighSpanDays < result.requiredWeighSpanDays
  return (
    <div data-testid="adaptive-calorie-target-insufficient" className="space-y-3">
      <p className="font-semibold">
        Pas encore assez de données ({countLabel(result.loggedDays, 'jour')} sur {result.requiredLoggedDays})
      </p>
      <p className="text-muted-foreground">
        Pour estimer votre dépense réelle, RCoach compare ce que vous mangez à l’évolution de
        votre poids sur les {result.windowDays} derniers jours.
      </p>
      <ul className="space-y-2">
        <CountRow label="Jours de diète complets" value={result.loggedDays} required={result.requiredLoggedDays} />
        <CountRow label="Pesées" value={result.weighIns} required={result.requiredWeighIns} />
      </ul>
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        {missingDays > 0 ? (
          <li>
            Notez tous vos repas pendant encore {countLabel(missingDays, 'jour')}.
          </li>
        ) : null}
        {missingWeighIns > 0 ? (
          <li>
            Pesez-vous encore {missingWeighIns} fois, de préférence le matin à jeun.
          </li>
        ) : null}
        {spanTooShort ? (
          <li>
            Espacez vos pesées : il faut au moins {result.requiredWeighSpanDays} jours entre la
            première et la dernière.
          </li>
        ) : null}
        {result.incompleteDays > 0 ? (
          <li>
            {result.incompleteDays} jour{result.incompleteDays > 1 ? 's' : ''} incomplet
            {result.incompleteDays > 1 ? 's' : ''} (repas oubliés) {result.incompleteDays > 1 ? 'ne sont' : 'n’est'} pas
            compté{result.incompleteDays > 1 ? 's' : ''}.
          </li>
        ) : null}
      </ul>
    </div>
  )
}

export function AdaptiveCalorieTargetCard({
  goal,
  weightEntries,
  nutritionSettings,
}: AdaptiveCalorieTargetCardProps) {
  const { user } = useAuth()
  const { isPremium, isLoading: subscriptionLoading } = useSubscriptionSummary()
  const { data: coaches = [] } = useMyCoaches()
  const upsertNutrition = useUpsertNutritionSettings()
  const { data: measurements } = useUserMeasurements()
  const sex = measurements?.sex ?? null
  const currentCalories = nutritionSettings.daily_calorie_target

  const today = toDateKey(new Date())
  const from = addDays(today, -(ADAPTIVE_WINDOW_DAYS - 1))
  const history = useNutritionLogHistory(from, today, currentCalories, isPremium)

  const [decision, setDecision] = useState<AdaptiveDecision | null>(() =>
    user?.id ? readAdaptiveDecision(user.id) : null,
  )

  const result = useMemo(
    () =>
      history.data
        ? computeAdaptiveCalorieTarget({
            meals: history.data,
            weights: weightEntries,
            currentCalories,
            goalType: goal.goal_type,
            sex,
            currentWeightKg: goal.current_weight_kg,
          })
        : null,
    [currentCalories, goal.goal_type, goal.current_weight_kg, history.data, sex, weightEntries],
  )

  if (subscriptionLoading) return null

  if (!isPremium) {
    return (
      <CardShell description="Premium : votre objectif calorique s’ajuste à votre dépense réelle.">
        <p className="text-muted-foreground">
          RCoach compare ce que vous mangez à l’évolution de votre poids pour estimer ce que vous
          dépensez vraiment, puis vous propose une nouvelle cible. Vous restez libre de
          l’accepter.
        </p>
        <Button variant="soft" size="sm" asChild>
          <Link to="/app/premium">
            <Crown className="size-4" aria-hidden />
            Découvrir Premium
          </Link>
        </Button>
      </CardShell>
    )
  }

  if (history.isLoading || !result) {
    return (
      <CardShell>
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </CardShell>
    )
  }

  const cooldownUntil = adaptiveCooldownUntil(decision)

  if (cooldownUntil) {
    return (
      <CardShell>
        <p data-testid="adaptive-calorie-target-cooldown" className="text-muted-foreground">
          {decision?.decision === 'accepted'
            ? `Objectif ajusté à ${kcal(currentCalories)} par jour.`
            : 'Proposition ignorée.'}{' '}
          Prochaine réévaluation le {format(cooldownUntil, 'EEEE d MMMM', { locale: fr })}, le
          temps de voir l’effet sur votre poids.
        </p>
      </CardShell>
    )
  }

  if (result.status === 'insufficient') {
    return (
      <CardShell>
        <InsufficientState result={result} />
        <Disclaimer />
      </CardShell>
    )
  }

  if (result.status === 'implausible') {
    return (
      <CardShell>
        <p data-testid="adaptive-calorie-target-implausible" className="text-muted-foreground">
          La dépense estimée ({kcal(result.observation.maintenance)} par jour) n’est pas
          vraisemblable : votre journal a sans doute des repas oubliés ou vos pesées sont
          irrégulières. Aucune proposition pour l’instant.
        </p>
        <Disclaimer />
      </CardShell>
    )
  }

  const { observation } = result
  const explanation = `Ces ${Math.round(observation.windowDays / 7)} dernières semaines, vous avez mangé en moyenne ${kcal(observation.avgIntake)} par jour et ${weightTrendSentence(observation.weeklyChangeKg)} : votre dépense estimée est de ${kcal(observation.maintenance)} par jour.`

  async function decide(next: AdaptiveDecision['decision']) {
    if (!user?.id || result?.status !== 'suggest') return
    if (next === 'accepted') {
      try {
        await upsertNutrition.mutateAsync({ daily_calorie_target: result.suggestedCalories })
      } catch {
        toast.error('Objectif non enregistré. Réessayez.')
        return
      }
      toast(`Objectif calorique : ${kcal(result.suggestedCalories)} par jour`, { duration: 3000 })
    }
    writeAdaptiveDecision(user.id, next)
    setDecision(readAdaptiveDecision(user.id))
  }

  return (
    <CardShell>
      <div className="flex flex-wrap gap-2">
        <Pill tone={observation.confidence === 'low' ? 'secondary' : 'accent'} className="text-[10px]">
          Estimation {TDEE_CONFIDENCE_LABELS[observation.confidence].toLowerCase()}
        </Pill>
      </div>
      <p data-testid="adaptive-calorie-target-explanation">{explanation}</p>

      {result.status === 'aligned' ? (
        <p className="font-semibold text-sage">
          Pour votre objectif ({goalRateLabel(result.goalWeeklyRateKg)}), votre cible actuelle de{' '}
          {kcal(currentCalories)} convient : rien à changer.
        </p>
      ) : (
        <>
          <p data-testid="adaptive-calorie-target-proposal">
            Pour votre objectif ({goalRateLabel(result.goalWeeklyRateKg)}), nous vous proposons{' '}
            <span className="font-semibold text-brand-accent tabular-nums">
              {kcal(result.suggestedCalories)}
            </span>{' '}
            par jour au lieu de {kcal(currentCalories)} ({result.delta > 0 ? '+' : '−'}
            {formatCalories(Math.abs(result.delta))} kcal).
          </p>
          {result.capped ? (
            <p className="text-xs text-muted-foreground">
              Chaque ajustement est limité (au plus {ADAPTIVE_MAX_STEP_KCAL} kcal ou 10 % par
              semaine) : la cible visée est d’environ {kcal(result.idealCalories)}.
            </p>
          ) : null}
          {result.floored ? (
            <p className="text-xs text-muted-foreground">
              RCoach ne propose jamais moins de {kcal(result.floorKcal)} par jour.
            </p>
          ) : null}
          {observation.confidence === 'low' ? (
            <p className="text-xs text-muted-foreground">
              Estimation peu fiable : des pesées plus régulières l’affineront.
            </p>
          ) : null}
          {coaches.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Vous êtes suivi par un coach : parlez-lui de cette proposition avant de l’accepter.
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="pill"
              className="sm:flex-1"
              disabled={upsertNutrition.isPending}
              onClick={() => void decide('accepted')}
            >
              Accepter {kcal(result.suggestedCalories)}
            </Button>
            <Button
              type="button"
              variant="soft"
              className="sm:flex-1"
              disabled={upsertNutrition.isPending}
              onClick={() => void decide('dismissed')}
            >
              Ignorer
            </Button>
          </div>
        </>
      )}
      <Disclaimer />
    </CardShell>
  )
}
