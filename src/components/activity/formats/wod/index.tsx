import type { ActivityFormatDefinition, LiveProps, RecapProps } from '@/components/activity/formats/contract'
import { buildWodResult, ROUND, roundDurations, wodSummary } from '@/components/activity/formats/wod/logic'
import { LiveActionButton, RecapCard } from '@/components/activity/parts'
import { formatClock } from '@/lib/activity/format'
import { activityMarks, splitDurations } from '@/lib/activity/session'
import type { ActivityView } from '@/lib/activity/types'
import { countLabel } from '@/lib/i18n/plural'

const RADIUS = 42
const LENGTH = 2 * Math.PI * RADIUS

/** Anneau : un arc par tour, long comme sa durée. Le tour en cours est plus pâle. */
function RoundRing({ rounds, total }: { rounds: readonly number[]; total: number }) {
  const done = rounds.reduce((sum, round) => sum + round, 0)
  const scale = LENGTH / Math.max(total, done, 1)
  const gap = rounds.length > 0 ? 1.5 : 0
  const arcs = [...rounds.map((round) => ({ length: round, opacity: 1 })), { length: total - done, opacity: 0.4 }]
  return (
    <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
      <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--surface2)" strokeWidth="14" />
      {arcs.map(({ length, opacity }, index) => {
        const start = arcs.slice(0, index).reduce((sum, arc) => sum + arc.length, 0) * scale
        const visible = length * scale - gap
        return visible > 0 ? (
          <circle
            key={index}
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="var(--sport)"
            strokeOpacity={opacity}
            strokeWidth="14"
            strokeDasharray={`${visible} ${LENGTH}`}
            strokeDashoffset={-start}
          />
        ) : null
      })}
    </svg>
  )
}

function Live({ draft, seconds }: LiveProps) {
  const rounds = splitDurations(activityMarks(draft.events, ROUND))
  const current = seconds - rounds.reduce((sum, round) => sum + round, 0)
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[290px]">
      <RoundRing rounds={rounds} total={seconds} />
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <p className="text-[56px] font-bold leading-none tracking-[-0.04em]">{formatClock(seconds)}</p>
        <p className="mt-2 text-xl font-bold text-(--sport)">{countLabel(rounds.length, 'tour', 'tours')}</p>
        <p className="mt-1 text-sm text-text2">ce tour : {formatClock(current)}</p>
      </div>
    </div>
  )
}

function LiveAction({ mark, paused }: LiveProps) {
  return (
    <LiveActionButton disabled={paused} onClick={() => mark(ROUND)}>
      Tour fini
    </LiveActionButton>
  )
}

function Imprint({ activity, size }: { activity: ActivityView; size: number }) {
  return (
    <div style={{ width: size, height: size }}>
      <RoundRing rounds={roundDurations(activity)} total={activity.moving_seconds} />
    </div>
  )
}

function Recap({ activity }: RecapProps) {
  const rounds = roundDurations(activity)
  if (rounds.length === 0) return null
  return (
    <RecapCard title="Tes tours">
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-sm text-text2">Le plus rapide</dt>
          <dd className="text-xl font-bold">{formatClock(Math.min(...rounds))}</dd>
        </div>
        <div>
          <dt className="text-sm text-text2">Le plus lent</dt>
          <dd className="text-xl font-bold">{formatClock(Math.max(...rounds))}</dd>
        </div>
      </dl>
    </RecapCard>
  )
}

export const wodFormat: ActivityFormatDefinition = {
  format: 'wod',
  color: 'var(--flame)',
  Live,
  LiveAction,
  Imprint,
  Recap,
  buildResult: buildWodResult,
  summary: wodSummary,
  stats: (activity) => {
    const count = roundDurations(activity).length
    return count > 0 ? [{ label: 'Tours', value: count }] : []
  },
}
