import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Target } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { AdaptiveCalorieTargetCard } from '@/components/goals/AdaptiveCalorieTargetCard'
import { GoalCoachingDevTools } from '@/components/goals/GoalCoachingDevTools'
import { GoalProjectionPremiumBlur } from '@/components/goals/GoalProjectionPremiumBlur'
import { WaistAdjustTile } from '@/components/goals/WaistAdjustTile'
import { WaistProgressChart } from '@/components/goals/WaistProgressChart'
import { WeightMaintainDriftGauge } from '@/components/goals/WeightMaintainDriftGauge'
import { WeightAdjustTile } from '@/components/goals/WeightAdjustTile'
import { WeightGoalReachedCelebrationOverlay } from '@/components/goals/WeightGoalReachedCelebrationOverlay'
import { WeightGoalSetupCelebrationOverlay } from '@/components/goals/WeightGoalSetupCelebrationOverlay'
import { WeightGoalSetupWizard } from '@/components/goals/WeightGoalSetupWizard'
import { WeightMilestoneOverlay } from '@/components/goals/WeightMilestoneOverlay'
import { WeightProgressChart } from '@/components/goals/WeightProgressChart'
import { CycleWeightNote } from '@/components/cycle/CycleWeightNote'
import { AthleteEmptyState } from '@/components/app/AthleteEmptyState'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FormMessage } from '@/components/ui/form'
import { Progress } from '@/components/ui/progress'
import { EstimateNotice, PageHeader, Pill, QueryErrorState } from '@/design-system'
import { useAdjustWeightGoal } from '@/hooks/useAdjustWeightGoal'
import {
  useNutritionSettings,
  useUpsertNutritionSettings,
} from '@/hooks/useNutritionSettings'
import { useWeightGoalSetupCelebration } from '@/hooks/useWeightGoalSetupCelebration'
import { useWeightEntries } from '@/hooks/useWeightEntries'
import { useWeightGoalProjectionBackfill } from '@/hooks/useWeightGoalProjectionBackfill'
import { useUpdateWeightGoal, useResolvedWeightGoal } from '@/hooks/useWeightGoal'
import {
  formatDailyCalorieGap,
  formatWeightKg,
  goalProgressPercent,
  hasTdeeProfileData,
  isMaintainGoalInRange,
  isWeightGoalReached,
  resolveStableProjection,
  type StableWeightGoalProjection,
  type WeightGoal,
  WEIGHT_GOAL_TYPE_LABELS,
} from '@/lib/goals/weight-goal'
import { readGoalSetupDraft } from '@/lib/goals/goal-setup-draft'
import { GOALS_FIRST_RUN_COPY } from '@/lib/app/athlete-first-run'
import { getLatestWeightLoggedAt } from '@/lib/measurements/current-weight'
import { useUserMeasurements } from '@/hooks/useUserMeasurements'
import { useEntitlement } from '@/hooks/useSubscription'
import { useWaistEntries } from '@/hooks/useWaistEntries'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { cn } from '@/lib/utils'

function formatWeeklyRate(weeklyRateKg: number) {
  if (weeklyRateKg < 0.1) {
    return `${Math.round(weeklyRateKg * 1000)} g/semaine`
  }
  return `${weeklyRateKg.toFixed(1).replace('.', ',')} kg/semaine`
}

type GoalsPageProps = {
  previewWeightGoalReached?: boolean
  previewWeightGoalSetup?: 'lose' | 'gain' | null
  previewWeightMilestone?: number | null
}

export function GoalsPage({
  previewWeightGoalReached = false,
  previewWeightGoalSetup = null,
  previewWeightMilestone = null,
}: GoalsPageProps) {
  const { user } = useAuth()
  const {
    data: goal,
    isLoading: goalLoading,
    isUnavailable: goalUnavailable,
    error: goalError,
    refetch: refetchGoal,
  } = useResolvedWeightGoal()
  const { data: nutritionSettings } = useNutritionSettings()
  const { data: userMeasurements } = useUserMeasurements()
  const { data: weightEntries = [], isLoading: entriesLoading } =
    useWeightEntries()
  const { data: waistEntries = [], isLoading: waistEntriesLoading } = useWaistEntries()
  const { entitled: hasGoalProjection } = useEntitlement('goal_projection')
  const updateGoal = useUpdateWeightGoal()
  const upsertNutrition = useUpsertNutritionSettings()
  const {
    onWizardCompleted,
    setupCelebrationPayload,
    setupCelebrationOpen,
    isSetupCelebrationPreview,
    nutritionSettings: setupCelebrationNutritionSettings,
    userMeasurements: setupCelebrationUserMeasurements,
    closeSetupCelebration,
  } = useWeightGoalSetupCelebration({
    previewGoalType: previewWeightGoalSetup,
  })
  useWeightGoalProjectionBackfill()

  const lastWeightLoggedAt = getLatestWeightLoggedAt(weightEntries)
  const projection: StableWeightGoalProjection | null =
    goal && nutritionSettings
      ? resolveStableProjection(
          goal,
          nutritionSettings,
          userMeasurements,
          lastWeightLoggedAt,
        )
      : null

  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardMode, setWizardMode] = useState<'create' | 'edit'>('create')
  const [milestoneOpen, setMilestoneOpen] = useState(false)
  const [milestoneCount, setMilestoneCount] = useState<number | null>(null)
  const [celebrationOpen, setCelebrationOpen] = useState(false)
  const [celebrationGoal, setCelebrationGoal] = useState<WeightGoal | null>(null)

  const openCelebration = useCallback((nextGoal: WeightGoal) => {
    setCelebrationGoal(nextGoal)
    setCelebrationOpen(true)
  }, [setCelebrationGoal, setCelebrationOpen])

  const { adjustWeight, isPending: adjustPending, error: adjustError } =
    useAdjustWeightGoal({
      onMilestone: (count) => {
        setMilestoneCount(count)
        setMilestoneOpen(true)
      },
      onGoalReached: openCelebration,
    })

  const isMaintainGoal = goal?.goal_type === 'maintain'
  const maintainInRange =
    isMaintainGoal && goal != null && isMaintainGoalInRange(goal)
  const goalReached =
    goal != null && !isMaintainGoal && isWeightGoalReached(goal)

  useEffect(() => {
    if (!previewWeightGoalReached || !goal) {
      return
    }

    openCelebration(goal)
  }, [previewWeightGoalReached, goal, openCelebration])

  useEffect(() => {
    if (previewWeightMilestone == null) {
      return
    }

    setMilestoneCount(previewWeightMilestone)
    setMilestoneOpen(true)
  }, [previewWeightMilestone])

  const handleSwitchToMaintain = useCallback(
    async ({
      applyCalorieSuggestion,
      suggestedCalories,
    }: {
      applyCalorieSuggestion: boolean
      suggestedCalories: number | null
    }) => {
      if (!celebrationGoal) {
        return
      }

      await updateGoal.mutateAsync({
        goal_type: 'maintain',
        target_weight_kg: celebrationGoal.current_weight_kg,
      })

      if (applyCalorieSuggestion && suggestedCalories != null && nutritionSettings) {
        await upsertNutrition.mutateAsync({
          daily_calorie_target: suggestedCalories,
        })
      }
    },
    [celebrationGoal, nutritionSettings, updateGoal, upsertNutrition],
  )

  const showWaistChart = userMeasurements?.waist_cm != null

  // Relu à chaque rendu : l'assistant qui se ferme laisse (ou efface) son brouillon.
  const hasSetupDraft = !wizardOpen && !goal && readGoalSetupDraft(user?.id) != null

  if (goalLoading) {
    return (
      <p className="text-sm text-muted-foreground">Chargement de l’objectif…</p>
    )
  }

  // Retour anticipé : monter l'assistant ou les cartes relancerait la lecture en échec, en boucle.
  if (goalUnavailable) {
    return (
      <>
        <PageHeader eyebrow="Progression" title="Objectif poids" />
        <QueryErrorState
          error={goalError}
          onRetry={() => void refetchGoal()}
          fallbackMessage="Impossible de charger votre objectif."
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Progression"
        title="Objectif poids"
        description="Suivez votre évolution et votre objectif visé."
      />

      <GoalCoachingDevTools />

      {!goal ? (
        <AthleteEmptyState
          variant="card"
          title={GOALS_FIRST_RUN_COPY.title}
          help={{ slug: 'demarrer', label: 'objectifs et premiers pas' }}
          testId="goals-first-run"
          actions={
            <Button
              type="button"
              variant="pill"
              onClick={() => {
                setWizardMode('create')
                setWizardOpen(true)
              }}
            >
              {hasSetupDraft ? 'Reprendre la configuration' : 'Définir un objectif'}
            </Button>
          }
        >
          {GOALS_FIRST_RUN_COPY.body}
        </AthleteEmptyState>
      ) : (
        <div className="space-y-4">
          <Card
            className={cn(
              (maintainInRange || goalReached) &&
                'bg-[color-mix(in_srgb,var(--sage)_10%,var(--surface))]',
            )}
          >
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle
                    className={cn(
                      'font-display font-black',
                      (maintainInRange || goalReached) && 'text-sage',
                    )}
                  >
                    {WEIGHT_GOAL_TYPE_LABELS[goal.goal_type]}
                  </CardTitle>
                  {!isMaintainGoal ? (
                    <CardDescription>
                      Cible : {formatWeightKg(goal.target_weight_kg)}
                      {goalReached ? ' — Objectif atteint !' : ''}
                    </CardDescription>
                  ) : null}
                </div>
                <Target
                  className={cn(
                    'size-5',
                    maintainInRange || goalReached
                      ? 'text-sage'
                      : 'text-brand-accent',
                  )}
                  aria-hidden
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <WeightAdjustTile
                goal={goal}
                disabled={adjustPending}
                onAdjust={(delta) => void adjustWeight(goal, delta)}
              />

              {isMaintainGoal ? (
                <WeightMaintainDriftGauge goal={goal} />
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Progression vers la cible</span>
                    <span>{Math.round(goalProgressPercent(goal))} %</span>
                  </div>
                  <Progress
                    value={goalProgressPercent(goal)}
                    aria-label="Progression vers la cible"
                    className={cn(
                      'h-2',
                      goalReached &&
                        'bg-sage/20 [&_[data-slot=progress-indicator]]:bg-sage',
                    )}
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  onClick={() => {
                    setWizardMode('edit')
                    setWizardOpen(true)
                  }}
                >
                  Modifier l’objectif
                </Button>
              </div>
            </CardContent>
          </Card>

          {projection ? (
            <Card>
              <CardHeader>
                <CardTitle className="font-display text-base font-black">
                  Projection
                </CardTitle>
                <CardDescription>
                  Projection basée sur votre plan nutritionnel — actualisée à
                  chaque pesée.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {projection.isReached ? (
                  <p className="font-medium text-sage">
                    Objectif atteint — bravo !
                  </p>
                ) : projection.weeklyRateKg > 0 && projection.projectedDate ? (
                  <GoalProjectionPremiumBlur
                    entitled={hasGoalProjection}
                    showPremiumCta
                  >
                    <div className="space-y-2">
                      {projection.paceStatus ? (
                        <Pill
                          tone={
                            projection.paceStatus.status === 'ahead'
                              ? 'solid-secondary'
                              : projection.paceStatus.status === 'on_track'
                                ? 'accent'
                                : 'secondary'
                          }
                          className="text-[10px]"
                        >
                          {projection.paceStatus.message}
                        </Pill>
                      ) : null}
                      <p>
                        Rythme estimé :{' '}
                        <span className="font-semibold">
                          {formatWeeklyRate(projection.weeklyRateKg)}
                        </span>
                      </p>
                      <p>
                        Objectif visé le{' '}
                        <span className="font-semibold text-brand-accent">
                          {format(projection.projectedDate, 'd MMMM yyyy', {
                            locale: fr,
                          })}
                        </span>
                      </p>
                      <p className="text-muted-foreground">
                        Encore {formatWeightKg(projection.remainingKg)} à{' '}
                        {goal.goal_type === 'lose' ? 'perdre' : 'gagner'} avec un{' '}
                        {formatDailyCalorieGap(projection.dailyDeficitKcal)}.
                      </p>
                      {projection.isStale ? (
                        <p className="text-xs text-muted-foreground">
                          Pesez-vous pour affiner votre suivi.
                        </p>
                      ) : null}
                    </div>
                  </GoalProjectionPremiumBlur>
                ) : (
                  <p className="text-muted-foreground">
                    Ajustez votre objectif calorique pour activer une projection
                    (déficit actuel : {projection.dailyDeficitKcal} kcal/j).
                  </p>
                )}
                {!projection.isReached && projection.weeklyRateKg > 0 && projection.projectedDate ? (
                  <EstimateNotice />
                ) : null}
              </CardContent>
            </Card>
          ) : !hasTdeeProfileData(
              userMeasurements,
              nutritionSettings,
              goal.current_weight_kg,
              goal.goal_type,
            ) ? (
            <Card>
              <CardContent className="pt-6 text-sm text-muted-foreground">
                Complétez vos mensurations et votre profil nutrition via « Modifier
                l’objectif » pour afficher une projection.
              </CardContent>
            </Card>
          ) : null}

          {nutritionSettings ? (
            <AdaptiveCalorieTargetCard
              goal={goal}
              weightEntries={weightEntries}
              nutritionSettings={nutritionSettings}
            />
          ) : null}

          <Card className="overflow-hidden">
            <CardHeader className="px-5">
              <CardTitle className="font-display text-base font-black">
                Courbe de poids
              </CardTitle>
              <CardDescription>
                Moyenne hebdomadaire de vos pesées et jalon projeté. Faites
                défiler pour parcourir la timeline (~2 mois visibles).
              </CardDescription>
            </CardHeader>
            <CardContent className="px-3 pb-2 pt-0">
              {entriesLoading ? (
                <p className="px-5 text-sm text-muted-foreground">Chargement…</p>
              ) : (
                <WeightProgressChart
                  entries={weightEntries}
                  goal={goal}
                  projection={projection}
                />
              )}
            </CardContent>
          </Card>

          <CycleWeightNote />
        </div>
      )}

      {showWaistChart && userMeasurements?.waist_cm != null ? (
        <div className="space-y-4">
          <WaistAdjustTile waistCm={userMeasurements.waist_cm} />

          <Card className="overflow-hidden">
            <CardHeader className="px-5">
              <CardTitle className="font-display text-base font-black">
                Tour de taille
              </CardTitle>
              <CardDescription>
                Moyenne hebdomadaire de vos mensurations. Faites défiler pour
                parcourir la timeline.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-3 pb-2 pt-0">
              {waistEntriesLoading ? (
                <p className="px-5 text-sm text-muted-foreground">Chargement…</p>
              ) : (
                <WaistProgressChart entries={waistEntries} />
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {adjustError && <FormMessage>{adjustError}</FormMessage>}

      <WeightGoalSetupWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        mode={wizardMode}
        onCompleted={onWizardCompleted}
      />

      <WeightMilestoneOverlay
        open={milestoneOpen}
        milestoneCount={milestoneCount ?? 0}
        goalLabel={
          goal ? WEIGHT_GOAL_TYPE_LABELS[goal.goal_type] : 'progression'
        }
        onClose={() => {
          setMilestoneOpen(false)
          setMilestoneCount(null)
        }}
      />

      {celebrationGoal && user?.id ? (
        <WeightGoalReachedCelebrationOverlay
          open={celebrationOpen}
          goal={celebrationGoal}
          entries={weightEntries}
          nutritionSettings={nutritionSettings}
          userMeasurements={userMeasurements}
          userId={user.id}
          isPreview={previewWeightGoalReached}
          onClose={() => {
            setCelebrationOpen(false)
            setCelebrationGoal(null)
          }}
          onSwitchToMaintain={handleSwitchToMaintain}
        />
      ) : null}

      {setupCelebrationPayload ? (
        <WeightGoalSetupCelebrationOverlay
          open={setupCelebrationOpen}
          payload={setupCelebrationPayload}
          nutritionSettings={setupCelebrationNutritionSettings}
          userMeasurements={setupCelebrationUserMeasurements}
          isPreview={isSetupCelebrationPreview}
          onClose={closeSetupCelebration}
        />
      ) : null}
    </>
  )
}
