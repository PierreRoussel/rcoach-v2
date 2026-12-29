import type { TrackDrawing } from '@/lib/activity/gps/drawing'

/** Tracé seul, sans carte : trait plein mesuré, pointillé estimé. */
export function TrackShape({
  drawing,
  width,
  height,
  color,
  stroke = 6,
  ends = false,
}: {
  drawing: TrackDrawing
  width: number
  height: number
  color: string
  stroke?: number
  /** Marque le départ. */
  ends?: boolean
}) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block w-full" role="img" aria-label="Tracé de la séance">
      {drawing.paths.map(({ d, estimated }, index) => (
        <path
          key={index}
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={estimated ? stroke * 0.5 : stroke}
          strokeDasharray={estimated ? `${stroke} ${stroke * 1.6}` : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {ends ? (
        <circle cx={drawing.start[0]} cy={drawing.start[1]} r={stroke * 1.4} fill="var(--bg)" stroke={color} strokeWidth={stroke * 0.8} />
      ) : null}
    </svg>
  )
}
