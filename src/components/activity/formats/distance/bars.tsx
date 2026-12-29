import { lapHeights } from '@/components/activity/formats/distance/logic'
import type { StepKind } from '@/components/activity/formats/distance/plan'
import { cn } from '@/lib/utils'

const WIDTH = 100

/** Une barre par tour : plus elle est haute, plus le tour est rapide. */
export function LapBars({ laps, className }: { laps: readonly number[]; className?: string }) {
  return (
    <div className={cn('flex aspect-[5/2] w-full items-end justify-center', className)} aria-hidden>
      {lapHeights(laps).map((height, index) => (
        <span
          key={index}
          className="max-w-[20%] flex-1 bg-(--sport)"
          style={{
            height: `${height * 100}%`,
            marginInline: `${9 / Math.max(laps.length, 5)}%`,
            borderRadius: 'min(6px, 25%)',
            opacity: height === 1 ? 1 : 0.6,
          }}
        />
      ))}
    </div>
  )
}

/** Profil d'un fractionné : parties rapides hautes, le reste bas ; `done` étapes déjà faites. */
export function PlanBars({
  steps,
  done,
  className,
}: {
  steps: ReadonlyArray<{ kind: StepKind; seconds?: number }>
  done: number
  className?: string
}) {
  // Une partie en mètres n'a pas de durée connue, et un long échauffement ne doit pas écraser le reste.
  const widths = steps.map(({ kind, seconds }) => (kind === 'fast' ? 1.2 : Math.min(3, Math.max(0.6, (seconds ?? 60) / 120))))
  const scale = WIDTH / widths.reduce((sum, width) => sum + width, 0)
  return (
    <svg viewBox={`0 0 ${WIDTH} 18`} className={className} aria-hidden>
      {steps.map(({ kind }, index) => {
        const x = widths.slice(0, index).reduce((sum, width) => sum + width, 0) * scale
        const width = widths[index]! * scale
        const height = kind === 'fast' ? 18 : 8
        return (
          <rect
            key={index}
            x={x}
            y={18 - height}
            width={width * 0.84}
            height={height}
            rx={Math.min(1.5, width * 0.25)}
            fill="var(--sport)"
            opacity={index < done ? 1 : 0.35}
          />
        )
      })}
    </svg>
  )
}
