import type { ActivityFormatDefinition } from '@/components/activity/formats/contract'
import { LiveDuration } from '@/components/activity/parts'
import { formatActivityDuration } from '@/lib/activity/format'

function Disc() {
  return (
    <svg viewBox="0 0 100 100" className="size-full" aria-hidden>
      <circle cx="50" cy="50" r="44" fill="var(--sport)" opacity="0.35" />
      <circle cx="50" cy="50" r="26" fill="var(--sport)" />
    </svg>
  )
}

export const freeFormat: ActivityFormatDefinition = {
  format: 'free',
  color: 'var(--text3)',
  Live: ({ seconds }) => <LiveDuration seconds={seconds} />,
  Imprint: ({ size }) => (
    <div style={{ width: size, height: size }}>
      <Disc />
    </div>
  ),
  buildResult: () => ({ details: { v: 1 } }),
  summary: (activity) => formatActivityDuration(activity.moving_seconds),
}
