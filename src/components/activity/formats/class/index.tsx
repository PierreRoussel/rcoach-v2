import type { ActivityFormatDefinition, LiveProps, RecapProps } from '@/components/activity/formats/contract'
import { buildClassResult, classMoments, classSummary, MOMENT } from '@/components/activity/formats/class/logic'
import { LiveActionButton, RecapCard } from '@/components/activity/parts'
import { formatClock } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'
import { countLabel } from '@/lib/i18n/plural'

const PETALS = [0, 60, 120, 180, 240, 300]

function Flower() {
  return (
    <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
      {PETALS.map((angle) => (
        <ellipse
          key={angle}
          cx="50"
          cy="27"
          rx="14"
          ry="23"
          fill="var(--sport)"
          opacity="0.45"
          transform={`rotate(${angle} 50 50)`}
        />
      ))}
    </svg>
  )
}

function Live({ draft, seconds }: LiveProps) {
  const moments = activityMarks(draft.events, MOMENT).length
  return (
    <>
      <div className="relative mx-auto aspect-square w-full max-w-[330px]">
        <Flower />
        <div className="absolute inset-0 grid place-items-center">
          <div className="grid size-[56%] place-content-center rounded-full bg-bg text-center">
            <p className="text-[48px] font-bold leading-none tracking-[-0.03em]">{formatClock(seconds)}</p>
          </div>
        </div>
      </div>
      <p className="text-center text-sm text-text2">
        {moments > 0
          ? countLabel(moments, 'moment marqué', 'moments marqués')
          : 'Pose ton téléphone, tu retrouveras tout à la fin.'}
      </p>
    </>
  )
}

function LiveAction({ mark, paused }: LiveProps) {
  return (
    <LiveActionButton disabled={paused} onClick={() => mark(MOMENT)}>
      Marquer
    </LiveActionButton>
  )
}

function Recap({ activity }: RecapProps) {
  const moments = classMoments(activity)
  if (moments.length === 0) return null
  return (
    <RecapCard title="Tes moments">
      <ul className="divide-y divide-line">
        {moments.map((moment, index) => (
          <li key={index} className="flex min-h-11 items-center justify-between text-sm">
            <span className="text-text2">Moment {index + 1}</span>
            <span className="font-bold">{formatClock(moment)}</span>
          </li>
        ))}
      </ul>
    </RecapCard>
  )
}

export const classFormat: ActivityFormatDefinition = {
  format: 'class',
  color: 'var(--sage)',
  Live,
  LiveAction,
  Imprint: ({ size }) => (
    <div style={{ width: size, height: size }}>
      <Flower />
    </div>
  ),
  Recap,
  buildResult: buildClassResult,
  summary: classSummary,
}
