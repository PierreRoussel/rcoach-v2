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
import { formatClock } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'

const setupOf = ({ draft }: Pick<WatchViewProps, 'draft'>) => readSetup(draft.setup, draft.sportKey)

function position({ draft, seconds }: WatchViewProps) {
  const plan = buildPlan(setupOf({ draft }))
  return { plan, ...planPosition(plan, activityMarks(draft.events, STEP), seconds) }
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
    if (id === STEP && intervals) {
      const { plan, index, elapsed } = position(props)
      if (index < plan.length && elapsed >= IGNORE_SECONDS) props.mark(STEP)
    }
  },
}
