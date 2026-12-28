import { Link } from '@tanstack/react-router'
import { ArrowRight, Flame } from 'lucide-react'
import { useEffect } from 'react'

import { AdaptiveProposalNotes } from '@/components/goals/AdaptiveProposalNotes'
import { FullscreenCarouselOverlay } from '@/components/subscription/FullscreenCarouselOverlay'
import { Button } from '@/components/ui/button'
import { EstimateNotice, Pill } from '@/design-system'
import { useAdaptiveDecision } from '@/hooks/useAdaptiveDecision'
import { useCountUp } from '@/hooks/useCountUp'
import { trackEvent } from '@/lib/analytics/track-event'
import {
  expectedWeeklyChangeLabel,
  formatWeeklyKg,
  goalRateLabel,
} from '@/lib/goals/adaptive-calorie-target'
import {
  METABOLISM_MIN_CHANGE_KCAL,
  type MetabolismInsight,
} from '@/lib/goals/metabolism-announcement'
import { countLabel } from '@/lib/i18n/plural'
import { TDEE_CONFIDENCE_LABELS } from '@/lib/nutrition/adaptive-tdee'
import { formatCalories } from '@/lib/nutrition/nutrient-math'
import { cn } from '@/lib/utils'

type MetabolismInsightOverlayProps = {
  insight: MetabolismInsight
  onClose: () => void
}

/** Écrans bas (360 × 640) : espacements réduits, puis défilement plutôt que contenu coupé. */
const SLIDE_CLASS =
  'mx-auto max-h-full w-full max-w-sm space-y-6 overflow-y-auto text-center [@media(max-height:700px)]:space-y-4'

function kcal(value: number) {
  return `${formatCalories(value)}\u00a0kcal`
}

function EnergyBar({
  label,
  value,
  max,
  barClassName,
}: {
  label: string
  value: number
  max: number
  barClassName: string
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-text2">{label}</span>
        <span className="font-semibold tabular-nums text-foreground">{kcal(value)}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-surface2" aria-hidden>
        <div
          className={cn('h-full rounded-full', barClassName)}
          style={{ width: `${Math.round((value / max) * 100)}%` }}
        />
      </div>
    </div>
  )
}

function EstimateSlide({ insight }: { insight: MetabolismInsight }) {
  const { observation, previousMaintenance } = insight
  const displayed = useCountUp(observation.maintenance, 1100)
  const max = Math.max(observation.avgIntake, observation.maintenance)
  const change = previousMaintenance == null ? 0 : observation.maintenance - previousMaintenance
  const trend = formatWeeklyKg(observation.weeklyChangeKg)

  return (
    <div className={SLIDE_CLASS}>
      <div className="flex flex-col items-center gap-3">
        <span className="flex size-16 items-center justify-center rounded-full bg-surface animate-workout-celebration-pop [@media(max-height:700px)]:hidden">
          <Flame className="size-8 text-brand-accent" aria-hidden />
        </span>
        <h2 className="font-display text-2xl font-black text-foreground">
          {previousMaintenance == null
            ? 'Votre métabolisme est estimé'
            : 'Votre métabolisme est à jour'}
        </h2>
        <p className="text-sm leading-relaxed text-text2">
          Grâce à vos {countLabel(observation.loggedDays, 'jour')} de repas notés et vos{' '}
          {countLabel(observation.weighIns, 'pesée')}, RCoach peut estimer ce que votre corps
          dépense vraiment.
        </p>
      </div>

      <div data-testid="metabolism-insight-value">
        {/* Le compteur animé est masqué aux lecteurs d'écran, qui lisent la valeur finale. */}
        <p className="font-display text-foreground tabular-nums" aria-hidden>
          <span className="text-[56px] font-black leading-none">
            {formatCalories(Math.round(displayed))}
          </span>{' '}
          <span className="text-base font-semibold text-text2">kcal / jour</span>
        </p>
        <p className="sr-only">{kcal(observation.maintenance)} par jour</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-text2">
          <Pill tone="accent" className="text-[10px]">
            Estimation {TDEE_CONFIDENCE_LABELS[observation.confidence].toLowerCase()}
          </Pill>
          <span className="tabular-nums">
            entre {formatCalories(observation.low)} et {kcal(observation.high)}
          </span>
        </div>
        {Math.abs(change) >= METABOLISM_MIN_CHANGE_KCAL ? (
          <p className="mt-2 text-xs text-text2" data-testid="metabolism-insight-change">
            {change > 0 ? '+' : '−'}
            {kcal(Math.abs(change))} depuis la dernière estimation
          </p>
        ) : null}
      </div>

      <div className="space-y-4 rounded-[20px] bg-surface p-5 text-left">
        <EnergyBar label="Vous mangez" value={observation.avgIntake} max={max} barClassName="bg-sage" />
        <EnergyBar
          label="Vous dépensez"
          value={observation.maintenance}
          max={max}
          barClassName="bg-accent-ui"
        />
        <p className="text-sm text-text2">
          Votre poids sur 3 semaines :{' '}
          <span className="font-semibold tabular-nums text-foreground">{trend}</span>
        </p>
      </div>
    </div>
  )
}

function TargetSlide({ insight, onClose }: MetabolismInsightOverlayProps) {
  const { accept, isPending } = useAdaptiveDecision()
  const suggests = insight.hasGoal && insight.status === 'suggest'
  const { maintenance } = insight.observation

  async function handleAccept() {
    if (await accept(insight.suggestedCalories)) {
      trackEvent('metabolism_insight_accept')
      onClose()
    }
  }

  if (!insight.hasGoal) {
    return (
      <div className={SLIDE_CLASS}>
        <h2 className="font-display text-2xl font-black text-foreground">Et maintenant ?</h2>
        <p className="text-sm leading-relaxed text-text2">
          Pour garder votre poids, visez environ {kcal(insight.observation.maintenance)} par jour.
          Choisissez un objectif de poids et RCoach ajustera votre cible à votre dépense réelle.
        </p>
        <div className="flex flex-col gap-3">
          <Button variant="pill" className="w-full" asChild>
            <Link to="/app/goals" search={{}} onClick={onClose}>
              Définir un objectif
            </Link>
          </Button>
          <Button type="button" variant="tonal" className="w-full" onClick={onClose}>
            Plus tard
          </Button>
        </div>
        <EstimateNotice />
      </div>
    )
  }

  return (
    <div className={SLIDE_CLASS}>
      <div className="space-y-2">
        <h2 className="font-display text-2xl font-black text-foreground">
          {suggests ? 'On ajuste votre objectif ?' : 'Votre objectif est le bon'}
        </h2>
        <p className="text-sm leading-relaxed text-text2">
          {suggests
            ? `Calculé sur votre dépense réelle, pour votre objectif (${goalRateLabel(insight.goalWeeklyRateKg)}).`
            : `Votre cible convient à votre dépense réelle et à votre objectif (${goalRateLabel(insight.goalWeeklyRateKg)}). Rien à changer.`}
        </p>
      </div>

      <div className="rounded-[20px] bg-surface p-5" data-testid="metabolism-insight-target">
        {suggests ? (
          <div className="flex items-end justify-center gap-4 tabular-nums">
            <div>
              <p className="text-xs text-text2">Aujourd’hui</p>
              <p className="font-display text-xl font-bold text-text2">
                {formatCalories(insight.currentCalories)}
              </p>
              <p className="mt-1 text-sm text-text2">
                {expectedWeeklyChangeLabel(maintenance, insight.currentCalories)}
              </p>
            </div>
            <ArrowRight className="mb-7 size-5 text-text3" aria-hidden />
            <div>
              <p className="text-xs text-text2">Proposé</p>
              <p className="font-display text-4xl font-black text-brand-accent">
                {formatCalories(insight.suggestedCalories)}
              </p>
              <p
                className="mt-1 text-sm font-semibold text-foreground"
                data-testid="metabolism-insight-expected-change"
              >
                {expectedWeeklyChangeLabel(maintenance, insight.suggestedCalories)}
              </p>
            </div>
          </div>
        ) : (
          <p className="font-display text-4xl font-black tabular-nums text-foreground">
            {formatCalories(insight.currentCalories)}
          </p>
        )}
        <p className="mt-2 text-xs text-text2">
          {suggests
            ? 'kcal par jour et variation de poids estimée par semaine'
            : `kcal par jour, soit ${expectedWeeklyChangeLabel(maintenance, insight.currentCalories)}`}
        </p>
      </div>

      {suggests ? (
        <div className="space-y-2">
          <AdaptiveProposalNotes proposal={insight} />
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        {suggests ? (
          <>
            <Button
              type="button"
              variant="pill"
              className="w-full"
              disabled={isPending}
              onClick={() => void handleAccept()}
            >
              Passer à {kcal(insight.suggestedCalories)}
            </Button>
            <Button
              type="button"
              variant="tonal"
              className="w-full"
              disabled={isPending}
              onClick={onClose}
            >
              Plus tard
            </Button>
            <p className="text-xs text-text2">
              La proposition reste disponible dans Objectif poids.
            </p>
          </>
        ) : (
          <Button type="button" variant="pill" className="w-full" onClick={onClose}>
            Continuer
          </Button>
        )}
      </div>
      <EstimateNotice />
    </div>
  )
}

export function MetabolismInsightOverlay({ insight, onClose }: MetabolismInsightOverlayProps) {
  useEffect(() => {
    trackEvent('metabolism_insight_view')
  }, [])

  return (
    <FullscreenCarouselOverlay
      open
      ariaLabel="Votre métabolisme estimé"
      slides={[
        <EstimateSlide key="estimate" insight={insight} />,
        <TargetSlide key="target" insight={insight} onClose={onClose} />,
      ]}
      onDismissLastStep={onClose}
    />
  )
}
