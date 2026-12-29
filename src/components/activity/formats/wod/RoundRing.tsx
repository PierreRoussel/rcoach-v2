const RADIUS = 42
const LENGTH = 2 * Math.PI * RADIUS

/** Anneau : un arc par tour, long comme sa durée. `current` est le tour en cours, plus pâle. */
export function RoundRing({ rounds, current, total }: { rounds: readonly number[]; current: number; total: number }) {
  const scale = LENGTH / Math.max(total, rounds.reduce((sum, round) => sum + round, 0) + current, 1)
  const gap = rounds.length > 0 ? Math.min(1.5, (LENGTH / (rounds.length + 1)) * 0.25) : 0
  const arcs = [...rounds.map((length) => ({ length, opacity: 1 })), { length: current, opacity: 0.4 }]
  return (
    <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
      <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--surface2)" strokeWidth="13" />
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
            strokeWidth="13"
            strokeDasharray={`${visible} ${LENGTH}`}
            strokeDashoffset={-start}
          />
        ) : null
      })}
    </svg>
  )
}
