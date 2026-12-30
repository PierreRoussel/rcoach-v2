import {
  distanceValue,
  draftLaps,
  formatDistance,
  formatLength,
  formatRate,
  LAP,
  rateUnit,
  rateValue,
  STEP,
} from '@/components/activity/formats/distance/logic'
import { buildPlan, IGNORE_SECONDS, planPosition, stepName } from '@/components/activity/formats/distance/plan'
import { distanceProfile } from '@/components/activity/formats/distance/profile'
import { readSetup } from '@/components/activity/formats/distance/setup'
import type { WatchFormat, WatchViewProps } from '@/components/activity/watch'
import type { WatchView } from '@/lib/wear/activity-snapshot'
import { gpsMode } from '@/lib/activity/gps/result'
import { useGpsStore } from '@/lib/activity/gps/store'
import { formatClock } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'

const setupOf = ({ draft }: Pick<WatchViewProps, 'draft'>) => readSetup(draft.setup, draft.sportKey)

function position({ draft, seconds }: WatchViewProps) {
  const plan = buildPlan(setupOf({ draft }))
  return { plan, ...planPosition(plan, activityMarks(draft.events, STEP), seconds) }
}

/** Pas de la distance affichée, comme `WatchSnapshot.kt` : la montre n'est pas réveillée à chaque foulée. */
const SHOWN_METERS = 50

function gpsView(props: WatchViewProps, meters: number, laps: readonly number[]): WatchView {
  const { draft, seconds } = props
  const setup = setupOf(props)
  const profile = distanceProfile(draft.sportKey)
  const kilometers = (value: number) =>
    (value / 1_000).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const shown = Math.floor(meters / SHOWN_METERS) * SHOWN_METERS
  const goal = setup.mode === 'goal' ? setup.goalKind : null
  const rate = shown >= 200 ? rateValue(seconds, meters, profile) : null
  // Arrondie à 5 s ou 0,5 km/h, pour ne changer que lorsque l'allure change vraiment.
  const rounded = rate === null ? null : profile.rate === 'speed' ? Math.round(rate * 2) / 2 : Math.round(rate / 5) * 5
  return {
    value: goal === 'distance' ? `${kilometers(shown)} / ${kilometers(setup.goalM)} km` : `${kilometers(shown)} km`,
    label: rounded === null ? undefined : `${formatRate(rounded, profile)} ${rateUnit(profile)}`,
    detail: laps.length > 0 ? `Km ${laps.length} en ${formatClock(laps.at(-1)!)}` : undefined,
    countdownEnd: goal === 'duration' && seconds < setup.goalS ? setup.goalS : undefined,
    actions: [],
  }
}

export const distanceWatch: WatchFormat = {
  view: (props) => {
    const { draft, seconds } = props
    const setup = setupOf(props)
    if (setup.mode === 'intervals') {
      const { plan, index, elapsed } = position(props)
      const step = plan[index]
      if (!step) return { label: 'Fractionné terminé', actions: [] }
      return {
        label: stepName(step, setup.reps),
        detail: step.meters ? formatLength(step.meters) : undefined,
        countdownEnd: step.seconds === undefined ? undefined : seconds - elapsed + step.seconds,
        actions: [{ id: STEP, label: 'Étape suivante' }],
      }
    }
    const profile = distanceProfile(draft.sportKey)
    const { laps, meters } = draftLaps(draft)
    const rate = rateValue(laps.reduce((sum, lap) => sum + lap, 0), meters, profile)
    const goal = setup.mode === 'goal' ? setup.goalKind : null
    if (gpsMode(draft) !== 'none') return gpsView(props, meters ?? 0, laps)
    return {
      value: meters
        ? goal === 'distance'
          ? `${distanceValue(meters, profile)} / ${formatDistance(setup.goalM, profile)}`
          : formatDistance(meters, profile)
        : undefined,
      label: rate === null ? undefined : `${formatRate(rate, profile)} ${rateUnit(profile)}`,
      detail: laps.length > 0 ? `Tour ${laps.length} en ${formatClock(laps.at(-1)!)}` : undefined,
      countdownEnd: goal === 'duration' && seconds < setup.goalS ? setup.goalS : undefined,
      actions: [{ id: LAP, label: 'Tour' }, ...(laps.length > 0 ? [{ id: 'undo', label: 'Annuler le tour' }] : [])],
    }
  },
  act: (id, props) => {
    const intervals = setupOf(props).mode === 'intervals'
    if (id === 'undo' && !intervals) props.undoMark(LAP)
    // Un double appui ne compte qu'une fois.
    if (id === LAP && !intervals) {
      if (props.seconds - (activityMarks(props.draft.events, LAP).at(-1)?.t ?? 0) >= IGNORE_SECONDS) props.mark(LAP)
    }
    // En GPS, le service a déjà passé l'étape : elle revient par son fichier, à la bonne heure.
    if (id === STEP && intervals && (gpsMode(props.draft) !== 'on' || useGpsStore.getState().failed)) {
      const { plan, index, elapsed } = position(props)
      if (index < plan.length && elapsed >= IGNORE_SECONDS) props.mark(STEP)
    }
  },
}
