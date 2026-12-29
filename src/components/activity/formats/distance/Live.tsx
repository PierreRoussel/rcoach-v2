import { lazy, Suspense, useEffect, useRef } from 'react'

import type { LiveProps } from '@/components/activity/formats/contract'
import { LapBars, PlanBars } from '@/components/activity/formats/distance/bars'
import {
  distanceValue,
  draftLaps,
  formatDistance,
  formatLength,
  formatRate,
  LAP,
  rateLabel,
  rateValue,
  secondsAtTarget,
  STEP,
} from '@/components/activity/formats/distance/logic'
import { buildPlan, IGNORE_SECONDS, planPosition, type PlanStep, stepName } from '@/components/activity/formats/distance/plan'
import { distanceProfile, type DistanceProfile } from '@/components/activity/formats/distance/profile'
import { type DistanceSetup, readSetup } from '@/components/activity/formats/distance/setup'
import { BigNumber, LiveActionButton, LiveDuration } from '@/components/activity/parts'
import { Button } from '@/components/ui/button'
import { useRestTimerAudio } from '@/hooks/useRestTimerAudio'
import { formatClock } from '@/lib/activity/format'
import { activeSeconds, activityMarks } from '@/lib/activity/session'
import { gpsMode } from '@/lib/activity/gps/result'
import { useGpsStore } from '@/lib/activity/gps/store'
import { cn } from '@/lib/utils'
import { notifyRestComplete } from '@/lib/workout/timer-haptics'

/** Fenêtre pour annuler une étape passée par erreur. */
const UNDO_SECONDS = 10

const GpsLive =
  import.meta.env.MODE === 'android' ? lazy(() => import('@/components/activity/formats/distance/GpsLive')) : null

export default function Live(props: LiveProps) {
  const { draft } = props
  const setup = readSetup(draft.setup, draft.sportKey)
  const profile = distanceProfile(draft.sportKey)
  const Mode = setup.mode === 'intervals' ? Intervals : Laps
  const gps = GpsLive !== null && gpsMode(draft) !== 'none'
  return (
    <>
      {gps && setup.mode !== 'intervals' ? null : <Mode {...props} setup={setup} profile={profile} />}
      {gps ? (
        <Suspense fallback={null}>
          <GpsLive {...props} setup={setup} profile={profile} />
        </Suspense>
      ) : null}
    </>
  )
}

export type ModeProps = LiveProps & { setup: DistanceSetup; profile: DistanceProfile }

/** Son et vibration quand `key` change pendant la séance, pas à l'ouverture de l'écran. */
export function useChangeCue(key: string | number | boolean) {
  const previous = useRef(key)
  useEffect(() => {
    if (previous.current === key) return
    previous.current = key
    notifyRestComplete()
  }, [key])
}

export function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-1 flex-col-reverse">
      <dt className="text-sm text-text2">{label}</dt>
      <dd className="text-[28px] font-bold leading-tight tracking-[-0.01em]">{value}</dd>
    </div>
  )
}

function UndoButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <Button type="button" variant="ghost" className="mx-auto min-h-11" onClick={onClick}>
      {children}
    </Button>
  )
}

function Laps({ draft, seconds, paused, undoMark, setup, profile }: ModeProps) {
  const { laps, lapM, meters } = draftLaps(draft)
  const last = laps.at(-1)
  const lapSeconds = laps.reduce((sum, lap) => sum + lap, 0)
  const rate = rateValue(lapSeconds, meters, profile)
  const goalS = setup.mode === 'goal' && setup.goalKind === 'duration' ? setup.goalS : null
  const goalM = setup.mode === 'goal' && setup.goalKind === 'distance' ? setup.goalM : null
  const reached = goalS !== null ? seconds >= goalS : goalM !== null && (meters ?? 0) >= goalM
  useChangeCue(reached)

  const clock = goalS !== null && !reached ? goalS - seconds : seconds
  const clockLabel = goalS !== null && !reached ? 'Temps restant' : 'Durée'
  const unit = profile.unit === 'km' ? 'kilomètres' : 'mètres'
  const progress = goalS !== null ? seconds / goalS : goalM !== null ? (meters ?? 0) / goalM : null

  const ahead =
    goalM !== null && setup.target > 0 && meters
      ? Math.round(secondsAtTarget(meters, setup.target, profile) - lapSeconds)
      : null
  const note = reached
    ? 'Objectif atteint. Tu peux continuer ou terminer.'
    : ahead !== null
      ? ahead === 0
        ? 'Pile dans ton rythme.'
        : `${formatClock(Math.abs(ahead))} ${ahead > 0 ? 'd’avance' : 'de retard'} sur ton rythme.`
      : goalM !== null && !meters && setup.target > 0
        ? `${formatDistance(goalM, profile)} en ${formatClock(Math.round(secondsAtTarget(goalM, setup.target, profile)))} à ton rythme.`
        : null

  return (
    <>
      {meters ? (
        <div className="space-y-4">
          <BigNumber
            value={distanceValue(meters, profile)}
            label={goalM !== null ? `${unit} sur ${distanceValue(goalM, profile)}` : unit}
          />
          <dl className="flex text-center">
            <Figure value={formatClock(clock)} label={clockLabel} />
            {rate !== null ? <Figure value={formatRate(rate, profile)} label={rateLabel(profile)} /> : null}
          </dl>
        </div>
      ) : clockLabel === 'Durée' ? (
        <LiveDuration seconds={seconds} />
      ) : (
        <BigNumber value={formatClock(clock)} label={clockLabel} />
      )}
      <div className="flex flex-col justify-end gap-2 text-center">
        {progress !== null ? (
          <div className="h-2 overflow-hidden rounded-full bg-surface2" aria-hidden>
            <div className="h-full rounded-full bg-(--sport)" style={{ width: `${Math.min(100, progress * 100)}%` }} />
          </div>
        ) : null}
        {note ? <p className="text-sm font-semibold">{note}</p> : null}
        {last !== undefined ? <LapBars laps={laps} className={cn('aspect-auto', progress === null ? 'h-20' : 'h-10')} /> : null}
        <p className="text-sm text-text2">
          {last !== undefined
            ? `Tour ${laps.length} en ${formatClock(last)}${laps.length > 1 && last === Math.min(...laps) ? ', le plus rapide' : ''}`
            : lapM
              ? `Touche « Tour » à chaque passage : il vaut ${formatLength(lapM)}.`
              : 'Marque un tour à chaque passage, si tu veux.'}
        </p>
        {last !== undefined && !paused ? <UndoButton onClick={() => undoMark(LAP)}>Annuler le tour</UndoButton> : null}
      </div>
    </>
  )
}

const stepSize = ({ meters, seconds = 0 }: PlanStep) => (meters ? formatLength(meters) : formatClock(seconds))

function Intervals({ draft, seconds, paused, undoMark, setup, profile }: ModeProps) {
  const plan = buildPlan(setup)
  const { index, elapsed, done, lastTap } = planPosition(plan, activityMarks(draft.events, STEP), seconds)
  const step = plan[index]
  const next = plan[index + 1]
  const left = step?.seconds === undefined ? null : step.seconds - elapsed
  const track = useGpsStore((state) => (state.revision > 0 && gpsMode(draft) === 'on' ? state.track : null))
  // En GPS, une étape en mètres se compte à rebours et finit seule.
  const metersLeft =
    track && step?.meters
      ? Math.max(0, Math.ceil((step.meters - track.meters + track.metersAt(seconds - elapsed)) / 10) * 10)
      : null
  useRestTimerAudio(!paused && left !== null, left ?? 0)
  useChangeCue(index)

  const fast = step?.kind === 'fast'
  const last = done.at(-1)
  const target =
    fast && setup.target > 0
      ? step.meters
        ? `cible ${formatClock(Math.round(secondsAtTarget(step.meters, setup.target, profile)))}`
        : `cible ${formatRate(setup.target, profile)} ${profile.rate === 'speed' ? 'km/h' : rateLabel(profile).split(' ').slice(1).join(' ')}`
      : null
  const detail = fast
    ? [step.meters ? formatLength(step.meters) : null, target].filter(Boolean).join(', ')
    : last?.kind === 'fast' && last.m
      ? `${formatLength(last.m)} en ${formatClock(last.s)}`
      : ''

  return (
    <>
      <div
        data-testid="distance-step"
        className={cn(
          'flex min-h-[200px] flex-1 flex-col items-center justify-center gap-3 rounded-[28px] px-3 text-center',
          fast ? 'bg-(--sport) text-bg' : 'bg-surface',
        )}
      >
        <p className="text-xl font-bold" role="status">
          {step ? stepName(step, setup.reps) : 'Fractionné terminé'}
        </p>
        <p className="text-[clamp(72px,27vw,108px)] font-bold leading-none tracking-[-0.045em]">
          {metersLeft ?? formatClock(step ? (left ?? elapsed) : seconds)}
        </p>
        <p className="min-h-6 text-base font-semibold">
          {metersLeft !== null ? ['mètres restants', target].filter(Boolean).join(', ') : step ? detail : 'Durée totale'}
        </p>
      </div>
      <div className="space-y-2 text-center">
        <PlanBars steps={plan} done={index} className="w-full" />
        <p className="text-sm text-text2">
          {next
            ? `Ensuite : ${stepName(next, setup.reps).toLowerCase()}, ${stepSize(next)}`
            : step
              ? 'Dernière étape'
              : 'Tu peux continuer ou terminer.'}
        </p>
        {lastTap !== null && !paused && seconds - lastTap < UNDO_SECONDS ? (
          <UndoButton onClick={() => undoMark(STEP)}>Revenir à l’étape d’avant</UndoButton>
        ) : null}
      </div>
    </>
  )
}

export function LiveAction({ draft, seconds, mark, paused }: LiveProps) {
  const setup = readSetup(draft.setup, draft.sportKey)
  // Un double appui ne compte qu'une fois. L'heure est relue : `seconds` peut dater du dernier battement.
  const isDoubleTap = (since: number) => activeSeconds(draft.events, Date.now()) - since < IGNORE_SECONDS
  if (setup.mode !== 'intervals') {
    const tap = () => {
      if (!isDoubleTap(activityMarks(draft.events, LAP).at(-1)?.t ?? 0)) mark(LAP)
    }
    return (
      <LiveActionButton disabled={paused} onClick={tap}>
        Tour
      </LiveActionButton>
    )
  }
  const plan = buildPlan(setup)
  const { index, elapsed } = planPosition(plan, activityMarks(draft.events, STEP), seconds)
  return (
    <LiveActionButton
      disabled={paused || index >= plan.length}
      onClick={() => {
        if (!isDoubleTap(seconds - elapsed)) mark(STEP)
      }}
    >
      Étape suivante
    </LiveActionButton>
  )
}
