import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { CalendarDays, Check, Dumbbell, Flag, Scale, Utensils, type LucideIcon } from 'lucide-react'

import { WeightGoalPathChart } from '@/components/goals/WeightGoalPathChart'
import { FullscreenCarouselOverlay } from '@/components/subscription/FullscreenCarouselOverlay'
import { Button } from '@/components/ui/button'
import { useGoalStepActivity } from '@/hooks/useGoalStepActivity'
import type { GoalStepRecap } from '@/lib/goals/goal-step-recap'
import { formatWeeklyRate, formatWeightKg } from '@/lib/goals/weight-goal'
import { pluralWord } from '@/lib/i18n/plural'

/** Écrans bas : défilement plutôt que contenu coupé. */
const SLIDE_CLASS =
  'mx-auto max-h-full w-full max-w-sm space-y-6 overflow-y-auto px-1 text-center [@media(max-height:700px)]:space-y-4'

function StepSlide({ recap }: { recap: GoalStepRecap }) {
  const { step, position, total, path } = recap
  return (
    <div className={SLIDE_CLASS}>
      <div className="flex flex-col items-center">
        <span className="flex size-20 items-center justify-center rounded-full bg-sage text-bg animate-workout-celebration-pop [@media(max-height:700px)]:hidden">
          <Check className="size-10" strokeWidth={3} aria-hidden />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Étape {position} sur {total} franchie
        </p>
        <h2 className="mt-1 font-display text-[56px] font-black leading-none tabular-nums text-foreground">
          {formatWeightKg(step.weight)}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-text2 [@media(max-height:700px)]:hidden">
          Bravo, c’est fait. Voici où vous en êtes sur votre chemin.
        </p>
      </div>
      <div className="rounded-[20px] bg-surface p-4 text-left">
        <WeightGoalPathChart path={path} />
      </div>
    </div>
  )
}

function StatTile({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <li className="rounded-[20px] bg-surface p-4 text-left">
      <Icon className="size-5 text-brand-accent" aria-hidden />
      <p className="mt-3 text-xl font-bold tabular-nums text-foreground">{value}</p>
      <p className="text-xs text-text2">{label}</p>
    </li>
  )
}

function StatsSlide({ recap, onClose }: { recap: GoalStepRecap; onClose: () => void }) {
  const { data: activity } = useGoalStepActivity(recap.from, recap.to)
  const { path, days, changeKg, weeklyPaceKg, weighIns } = recap
  const next = path.nextStep
  const weeks = Math.round(days / 7)

  return (
    <div className={SLIDE_CLASS} data-testid="goal-step-recap-stats">
      <div>
        <h2 className="font-display text-2xl font-black text-foreground">
          {path.goalType === 'lose' ? '−' : '+'}
          {formatWeightKg(changeKg)} en{' '}
          {days < 14
            ? `${days} ${pluralWord(days, 'jour')}`
            : `${weeks} ${pluralWord(weeks, 'semaine')}`}
        </h2>
        <p className="mt-1 text-sm text-text2">
          Du {format(recap.from, 'd MMMM', { locale: fr })} au{' '}
          {format(recap.to, 'd MMMM', { locale: fr })}
        </p>
      </div>

      {/* Une donnée absente ou pas encore lue n'est jamais affichée comme un zéro. */}
      <ul className="grid grid-cols-2 gap-3">
        {activity && activity.sessions > 0 ? (
          <StatTile
            icon={Dumbbell}
            value={String(activity.sessions)}
            label={`${pluralWord(activity.sessions, 'séance')} ${pluralWord(activity.sessions, 'terminée')}`}
          />
        ) : null}
        {activity && activity.loggedDays > 0 ? (
          <StatTile
            icon={Utensils}
            value={String(activity.loggedDays)}
            label={`${pluralWord(activity.loggedDays, 'jour')} de repas notés`}
          />
        ) : null}
        {weighIns > 0 ? (
          <StatTile icon={Scale} value={String(weighIns)} label={pluralWord(weighIns, 'pesée')} />
        ) : null}
        {weeklyPaceKg != null ? (
          <StatTile
            icon={CalendarDays}
            value={formatWeeklyRate(weeklyPaceKg).replace('/semaine', '')}
            label="par semaine"
          />
        ) : null}
      </ul>

      {recap.isLossTooFast ? (
        <p className="text-sm leading-relaxed text-text2">
          Vous perdez plus de 1 % de votre poids par semaine. Un rythme plus doux protège vos
          muscles et se tient mieux dans la durée.
        </p>
      ) : null}

      {next ? (
        <div className="flex items-center gap-4 rounded-[20px] bg-surface p-5 text-left">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-brand-accent">
            <Flag className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-base font-bold tabular-nums text-foreground">
              {next.isTarget ? 'Dernière étape' : 'Prochaine étape'} : {formatWeightKg(next.weight)}
            </p>
            <p className="text-sm tabular-nums text-text2">
              Plus que {formatWeightKg(Math.abs(path.current.weight - next.weight))}
            </p>
          </div>
        </div>
      ) : null}

      <Button type="button" variant="pill" className="w-full" onClick={onClose}>
        Continuer
      </Button>
    </div>
  )
}

export function GoalStepRecapOverlay({
  recap,
  onClose,
}: {
  recap: GoalStepRecap
  onClose: () => void
}) {
  return (
    <FullscreenCarouselOverlay
      open
      ariaLabel="Étape franchie"
      slides={[
        <StepSlide key="step" recap={recap} />,
        <StatsSlide key="stats" recap={recap} onClose={onClose} />,
      ]}
      onDismissLastStep={onClose}
    />
  )
}
