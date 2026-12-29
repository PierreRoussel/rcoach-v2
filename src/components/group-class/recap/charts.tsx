import { RC, ZONE_COLORS, ZONE_LABELS, ZONE_NAMES } from '@/components/workout/recap/colors'
import type { TrendPoint } from '@/lib/group-class/compare'

const WIDTH = 318
const LEFT = 30

/** Deux courbes alignées sur le début du cours. Une minute sans mesure interrompt le trait. */
export function HeartCurves({
  now,
  before,
  beforeLabel,
}: {
  now: number[]
  before: number[] | null
  beforeLabel: string | null
}) {
  const height = 132
  const values = [...now, ...(before ?? [])].filter((bpm) => bpm > 0)
  const low = Math.floor((Math.min(...values) - 5) / 20) * 20
  const high = Math.ceil((Math.max(...values) + 5) / 20) * 20
  const minutes = Math.max(now.length, before?.length ?? 0)
  const x = (index: number) => LEFT + (index * (WIDTH - LEFT - 4)) / Math.max(1, minutes - 1)
  const y = (bpm: number) => 8 + ((high - bpm) * (height - 16)) / (high - low)
  const path = (series: number[]) =>
    series
      .map((bpm, index) =>
        bpm > 0 ? `${index > 0 && series[index - 1] > 0 ? 'L' : 'M'}${x(index).toFixed(1)} ${y(bpm).toFixed(1)}` : '',
      )
      .join('')
  const middle = Math.round((low + high) / 2)

  return (
    <>
      <svg
        viewBox={`0 0 ${WIDTH} ${height + 20}`}
        style={{ width: '100%', display: 'block' }}
        role="img"
        aria-label={`Fréquence cardiaque minute par minute sur ${minutes} minutes${before ? `, cette fois et le ${beforeLabel}` : ''}`}
      >
        {[low, middle, high].map((bpm) => (
          <g key={bpm}>
            <path d={`M${LEFT} ${y(bpm)}H${WIDTH}`} stroke={RC.inset} />
            <text x="0" y={y(bpm) + 4} fontSize="12" fill={RC.text3}>
              {bpm}
            </text>
          </g>
        ))}
        {before ? (
          <path d={path(before)} fill="none" stroke={RC.text3} strokeWidth="1.75" strokeDasharray="4 4" strokeLinejoin="round" />
        ) : null}
        <path d={path(now)} fill="none" stroke={RC.pink} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <text x={LEFT} y={height + 15} fontSize="12" fill={RC.text3}>
          0
        </text>
        <text x={WIDTH} y={height + 15} fontSize="12" textAnchor="end" fill={RC.text3}>
          {minutes} min
        </text>
      </svg>
      {before ? (
        <div className="rcp-class-legend">
          <span>
            <i style={{ borderTop: `3px solid ${RC.pink}` }} />
            Cette fois
          </span>
          <span>
            <i style={{ borderTop: `2px dashed ${RC.text3}` }} />
            {beforeLabel}
          </span>
        </div>
      ) : null}
    </>
  )
}

/** Barres superposées : cette fois en couleur, la venue de référence dessous. */
export function ZoneBars({ now, before }: { now: number[]; before: number[] | null }) {
  const max = Math.max(1, ...now, ...(before ?? []))
  return [4, 3, 2, 1, 0].map((zone) => (
    <div key={zone} className="rcp-class-zone">
      <span>
        <b>{ZONE_NAMES[zone]}</b> {ZONE_LABELS[zone]}
      </span>
      <span aria-hidden>
        <i style={{ height: 9, width: `${(now[zone] / max) * 100}%`, background: ZONE_COLORS[zone] }} />
        {before ? (
          <i style={{ height: 5, width: `${(before[zone] / max) * 100}%`, background: RC.text3 }} />
        ) : null}
      </span>
      <span>
        <b>{now[zone]} min</b>
        {before ? ` / ${before[zone]}` : ''}
      </span>
    </div>
  ))
}

export function VisitTrend({ points, dayLabel }: { points: TrendPoint[]; dayLabel: (iso: string) => string }) {
  const values = points.map((point) => point.avgBpm)
  const low = Math.min(...values)
  const span = Math.max(8, Math.max(...values) - low)
  const x = (index: number) => 22 + (index * 274) / (points.length - 1)
  const y = (bpm: number) => 104 - ((bpm - low) * 72) / span
  const last = points.length - 1
  return (
    <svg
      viewBox="0 0 318 146"
      style={{ width: '100%', display: 'block' }}
      role="img"
      aria-label={`Fréquence moyenne de tes ${points.length} dernières venues : ${values.join(', ')} bpm`}
    >
      <path d="M8 124H310" stroke={RC.inset} />
      <path
        d={points.map((point, index) => `${index ? 'L' : 'M'}${x(index)} ${y(point.avgBpm)}`).join('')}
        fill="none"
        stroke={RC.pink}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {points.map((point, index) => (
        <g key={point.startedAt}>
          <circle cx={x(index)} cy={y(point.avgBpm)} r={index === last ? 6 : 4} fill={RC.pink} stroke={RC.tile} strokeWidth="2" />
          {index === 0 || index === last ? (
            <text x={x(index)} y={y(point.avgBpm) - 12} textAnchor="middle" fontSize="14" fontWeight="700" fill={RC.text}>
              {point.avgBpm}
            </text>
          ) : null}
        </g>
      ))}
      <text x="8" y="142" fontSize="12" fill={RC.text3}>
        {dayLabel(points[0].startedAt)}
      </text>
      <text x="310" y="142" textAnchor="end" fontSize="12" fill={RC.text3}>
        {dayLabel(points[last].startedAt)}
      </text>
    </svg>
  )
}
