import { intervalsDone, roundDurations, wodScore } from '@/components/activity/formats/wod/logic'
import { endSeconds } from '@/components/activity/formats/wod/plan'
import { RoundRing } from '@/components/activity/formats/wod/RoundRing'
import type { ActivityView } from '@/lib/activity/types'

export function WodImprint({ activity, size }: { activity: ActivityView; size: number }) {
  const { plan, done, seconds } = wodScore(activity)
  const timed = roundDurations(activity)
  let ring: { rounds: number[]; current: number; total: number }
  if (plan.type === 'tabata') ring = { rounds: Array<number>(intervalsDone(plan, seconds)).fill(1), current: 0, total: plan.sets }
  else if (timed.length === 0 && done > 0) ring = { rounds: Array<number>(Math.min(done, 60)).fill(1), current: 0, total: Math.min(done, 60) }
  else {
    const rest = Math.max(0, seconds - timed.reduce((sum, round) => sum + round, 0))
    ring = { rounds: timed, current: rest, total: plan.type === 'amrap' ? (endSeconds(plan) ?? seconds) : seconds }
  }
  return (
    <div style={{ width: size, height: size }}>
      <RoundRing {...ring} />
    </div>
  )
}
