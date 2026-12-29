import { levelLabel } from '@/lib/workout/recap-metrics'

const SEGMENTS = Array.from({ length: 21 }, (_, index) => index)
const SEGMENT_PATH = (() => {
  const angle = Math.PI / 21 - 0.045
  const x = 92 * Math.sin(angle)
  const y = 92 * Math.cos(angle)
  return `M${100 - x} ${100 - y}A92 92 0 0 1 ${100 + x} ${100 - y}`
})()

/** Effort sur 21 : la même échelle pour tous les sports. */
export function EffortRing({ score }: { score: number }) {
  return (
    <div className="relative mx-auto size-[210px]" data-testid="activity-effort">
      <svg viewBox="0 0 200 200" className="size-full" aria-hidden>
        {SEGMENTS.map((segment) => (
          <g key={segment} transform={`rotate(${(segment * 360) / 21} 100 100)`} fill="none" strokeWidth="14">
            <path d={SEGMENT_PATH} stroke="var(--surface2)" />
            <path
              d={SEGMENT_PATH}
              stroke="var(--sport)"
              strokeOpacity={Math.max(0, Math.min(1, score - segment))}
            />
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <p className="text-sm font-semibold text-(--sport)">{levelLabel('effort', score)}</p>
        <p className="text-[56px] font-bold leading-none tracking-[-0.03em]">
          {score.toLocaleString('fr-FR', { minimumFractionDigits: 1 })}
        </p>
        <p className="mt-1 text-sm text-text2">sur 21</p>
      </div>
    </div>
  )
}
