import type { ResolutionSimulation } from '@/lib/marketing/resolution-simulator'
import { buildChartGeometry } from '@/lib/marketing/resolution-chart'

const WIDTH = 320
const HEIGHT = 150

type ResolutionChartProps = {
  simulation: ResolutionSimulation
  startLabel: string
  endLabel: string
}

/**
 * Courbe de la simulation qui se dessine (trait 1,1 s), aire qui apparaît, puis jalons qui
 * « poppent » un à un ; le point d'arrivée pulse. Statique en reduced-motion.
 */
export function ResolutionChart({ simulation, startLabel, endLabel }: ResolutionChartProps) {
  const geometry = buildChartGeometry(simulation, WIDTH, HEIGHT)

  return (
    <figure className="m-0" aria-label={`Courbe de ${startLabel} à ${endLabel}`}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full overflow-visible" aria-hidden>
        <line x1={0} x2={WIDTH} y1={geometry.targetY} y2={geometry.targetY} stroke="var(--line-strong)" strokeDasharray="4 5" />
        <path className="rs-area" d={geometry.areaPath} fill="var(--soft-accent)" />
        <path
          className="rs-line"
          d={geometry.linePath}
          pathLength={1}
          fill="none"
          stroke="var(--brand-accent)"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {geometry.milestones.map((point, index) => (
          <circle
            key={point.week}
            className="rs-dot"
            style={{ animationDelay: `${450 + (index + 1) * (900 / (geometry.milestones.length + 1))}ms` }}
            cx={point.x}
            cy={point.y}
            r={5}
            fill="var(--background)"
            stroke="var(--brand-accent)"
            strokeWidth={3}
          />
        ))}
        <circle className="rs-target-pulse" cx={geometry.end.x} cy={geometry.end.y} r={7} fill="var(--brand-accent)" />
        <circle
          className="rs-dot"
          style={{ animationDelay: '1300ms' }}
          cx={geometry.end.x}
          cy={geometry.end.y}
          r={7}
          fill="var(--brand-accent)"
        />
      </svg>
      <figcaption className="mt-2 flex justify-between text-xs font-semibold text-text3 tabular-nums">
        <span>{startLabel}</span>
        <span>{endLabel}</span>
      </figcaption>
    </figure>
  )
}
