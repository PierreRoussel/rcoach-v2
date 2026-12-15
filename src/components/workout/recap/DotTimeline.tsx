import type { TonnageMinutePoint } from '@/lib/workout/recap-metrics'
import { formatTonnes, zoneOf } from '@/lib/workout/recap-metrics'

import { RC, ZONE_COLORS } from './colors'

type DotTimelineProps = {
  width: number
  height: number
  /** Rayon des points : 2,1 (stories) ou 1,7 (tuile Cœur). */
  radius?: number
} & (
  | { mode: 'heart'; perMinute: number[]; maxBpm: number; maxHeartRate: number }
  | { mode: 'tonnage'; points: TonnageMinutePoint[]; totalKg: number; showTotal?: boolean }
)

/**
 * Courbe en points, un point par minute — style validé, utilisé tel quel
 * dans la tuile Cœur et dans les deux stories.
 */
export function DotTimeline(props: DotTimelineProps) {
  const { width: W, height: H, radius = 2.1 } = props
  const count = props.mode === 'heart' ? props.perMinute.length : props.points.length
  const pitch = count > 1 ? (W - 4) / (count - 1) : 0

  return (
    <svg width={W} height={H} style={{ overflow: 'visible', display: 'block' }} aria-hidden>
      {props.mode === 'heart'
        ? props.perMinute.map((bpm, index) => {
            const top = Math.max(props.maxBpm, 81)
            const y = H - 3 - ((Math.max(bpm, 80) - 80) / (top - 80)) * (H - 6)
            return (
              <circle
                key={index}
                cx={(2 + index * pitch).toFixed(1)}
                cy={y.toFixed(1)}
                r={radius}
                style={{ fill: ZONE_COLORS[zoneOf(bpm, props.maxHeartRate)] }}
              />
            )
          })
        : props.points.map((point, index) => {
            const total = props.totalKg > 0 ? props.totalKg : 1
            const y = H - 3 - (point.cumulative / total) * (H - 6)
            return (
              <circle
                key={index}
                cx={(2 + index * pitch).toFixed(1)}
                cy={y.toFixed(1)}
                r={radius}
                style={{ fill: point.isRecord ? RC.text : RC.gold }}
                opacity={point.hasWork ? 1 : 0.5}
              />
            )
          })}
      {props.mode === 'tonnage' && props.showTotal !== false ? (
        <text
          x={W}
          y={-4}
          textAnchor="end"
          style={{ fill: RC.text }}
          fontSize={10}
          fontWeight={800}
        >
          {formatTonnes(props.totalKg)}
        </text>
      ) : null}
    </svg>
  )
}
