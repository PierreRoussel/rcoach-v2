import { LapBars } from '@/components/activity/formats/distance/bars'
import { Figure, type ModeProps, useChangeCue } from '@/components/activity/formats/distance/Live'
import {
  draftLaps,
  formatDistance,
  formatRate,
  rateLabel,
  rateValue,
  secondsAtTarget,
} from '@/components/activity/formats/distance/logic'
import { SignalPill, type SignalState } from '@/components/activity/formats/distance/SignalPill'
import { BigNumber } from '@/components/activity/parts'
import { Button } from '@/components/ui/button'
import { useActivityStore } from '@/lib/activity/activity-store'
import { formatClock } from '@/lib/activity/format'
import { gpsMode } from '@/lib/activity/gps/result'
import { useGpsStore } from '@/lib/activity/gps/store'
import { activeMs } from '@/lib/activity/session'

/** Attente avant de proposer de continuer sans : le premier signal est souvent plus long à venir. */
const FIRST_WAIT = 60
const LOST_WAIT = 30

/** Toujours deux décimales : le chiffre ne saute pas de largeur. */
const kilometers = (meters: number) =>
  (Math.floor(meters / 10) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Séance mesurée par GPS. En fractionné, seulement l'état du signal : les étapes gardent leur écran. */
export default function GpsLive({ draft, seconds, paused, setup, profile }: ModeProps) {
  const { track, failed } = useGpsStore()
  const stopped = gpsMode(draft) === 'stopped'
  const { laps, meters } = draftLaps(draft)
  // Recalculé à chaque battement du chrono, donc deux fois par seconde.
  const now = draft.events[0]!.at + wallOffset(draft.events, seconds)
  const lost = track?.lost(now) ?? false
  const waiting = track?.lastFixAt ? Math.floor((now - track.lastFixAt) / 1_000) : seconds
  const state: SignalState = stopped ? 'stopped' : failed ? 'off' : !track?.lastFixAt ? 'searching' : lost ? 'lost' : 'on'
  const offer = !stopped && !paused && (failed || waiting >= (track?.lastFixAt ? LOST_WAIT : FIRST_WAIT))

  const notice = offer ? (
    <section className="rounded-[20px] bg-surface p-5 text-center" aria-label="Signal GPS">
      <p className="font-bold">
        {failed ? 'Le GPS n’a pas pu démarrer' : `On attend le GPS depuis ${formatClock(waiting)}`}
      </p>
      <p className="mt-1 text-sm text-text2">Ta durée continue de compter.</p>
      <Button
        type="button"
        variant="ghost"
        className="min-h-11"
        onClick={() => useActivityStore.getState().setFields({ gpsOff: true })}
      >
        Continuer sans GPS
      </Button>
    </section>
  ) : null

  const goalS = setup.mode === 'goal' && setup.goalKind === 'duration' ? setup.goalS : null
  const goalM = setup.mode === 'goal' && setup.goalKind === 'distance' ? setup.goalM : null
  const reached = goalS !== null ? seconds >= goalS : goalM !== null && (meters ?? 0) >= goalM
  useChangeCue(reached)

  if (setup.mode === 'intervals') {
    return (
      <div className="space-y-3 text-center">
        <SignalPill state={state} />
        {notice}
      </div>
    )
  }

  const speed = stopped || paused ? null : (track?.speed(now) ?? null)
  // Allure arrondie à 5 s : au-delà, elle bouge à chaque foulée sans rien dire de plus.
  const current =
    speed === null ? '–' : profile.rate === 'speed' ? formatRate(speed * 3.6, profile) : formatClock(Math.round(1_000 / speed / 5) * 5)
  const average = rateValue(seconds, meters, profile)
  const progress = goalS !== null ? seconds / goalS : goalM !== null ? (meters ?? 0) / goalM : null
  const last = laps.at(-1)
  const ahead =
    goalM !== null && !reached && setup.target > 0 && (meters ?? 0) >= 500
      ? Math.round(secondsAtTarget(meters!, setup.target, profile) - seconds)
      : null
  const note = reached
    ? 'Objectif atteint. Tu peux continuer ou terminer.'
    : ahead !== null
      ? ahead === 0
        ? 'Pile dans ton rythme.'
        : `${formatClock(Math.abs(ahead))} ${ahead > 0 ? 'd’avance' : 'de retard'} sur ton rythme.`
      : null

  return (
    <>
      <div className="space-y-4 text-center">
        <SignalPill state={state} />
        <BigNumber
          value={kilometers(meters ?? 0)}
          label={goalM !== null ? `kilomètres sur ${formatDistance(goalM, profile).replace(' km', '')}` : 'kilomètres'}
        />
        <dl className="flex">
          <Figure
            value={formatClock(goalS !== null && !reached ? goalS - seconds : seconds)}
            label={goalS !== null && !reached ? 'Temps restant' : 'Durée'}
          />
          <Figure value={current} label={rateLabel(profile)} />
          <Figure value={average === null ? '–' : formatRate(average, profile)} label="Moyenne" />
        </dl>
      </div>
      <div className="flex flex-col justify-end gap-2 text-center">
        {progress !== null ? (
          <div className="h-2 overflow-hidden rounded-full bg-surface2" aria-hidden>
            <div className="h-full rounded-full bg-(--sport)" style={{ width: `${Math.min(100, progress * 100)}%` }} />
          </div>
        ) : null}
        {note ? <p className="text-sm font-semibold">{note}</p> : null}
        {notice ?? (
          <>
            {last !== undefined ? <LapBars laps={laps} className={`aspect-auto ${progress === null ? 'h-24' : 'h-12'}`} /> : null}
            <p className="text-sm text-text2">
              {last !== undefined
                ? `Km ${laps.length} en ${formatClock(last)}${laps.length > 1 && last === Math.min(...laps) ? ', ton plus rapide' : ''}`
                : stopped
                  ? 'Tu pourras compléter la distance à la fin.'
                  : 'Tu peux verrouiller ton téléphone, la mesure continue.'}
            </p>
          </>
        )}
      </div>
    </>
  )
}

/** Du temps actif affiché à l'heure de l'horloge : pauses comprises. */
function wallOffset(events: ModeProps['draft']['events'], seconds: number): number {
  const last = events.at(-1)!.at
  return last - events[0]!.at + Math.max(0, seconds * 1_000 - activeMs(events, last))
}
