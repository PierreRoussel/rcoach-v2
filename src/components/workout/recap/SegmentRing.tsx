import { RC } from './colors'

type SegmentRingProps = {
  value: number
  max?: number
  color: string
  size?: number
  strokeWidth?: number
}

/** Anneau segmenté (1 segment = 1 point) — segment partiel à 45 %. */
export function SegmentRing({ value, max = 21, color, size = 104, strokeWidth = 9 }: SegmentRingProps) {
  const center = size / 2
  const radius = size / 2 - 8
  const whole = Math.floor(value)
  const partial = value - whole
  const point = (angle: number) => [
    (center + radius * Math.sin(angle)).toFixed(1),
    (center - radius * Math.cos(angle)).toFixed(1),
  ]

  return (
    <svg width={size} height={size} aria-hidden>
      {Array.from({ length: max }, (_, index) => {
        const a0 = (index / max) * 2 * Math.PI + 0.06
        const a1 = ((index + 1) / max) * 2 * Math.PI - 0.06
        const [x1, y1] = point(a0)
        const [x2, y2] = point(a1)
        const lit = index < whole
        const part = index === whole && partial > 0
        return (
          <path
            key={index}
            d={`M${x1},${y1} A${radius},${radius} 0 0 1 ${x2},${y2}`}
            style={{ stroke: lit || part ? color : RC.inset, strokeOpacity: part ? 0.45 : 1 }}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="butt"
          />
        )
      })}
    </svg>
  )
}
