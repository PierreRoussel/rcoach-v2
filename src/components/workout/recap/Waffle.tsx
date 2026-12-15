type WaffleCell = { color: string; opacity?: number }

type WaffleProps = {
  cells: WaffleCell[]
  columns?: number
  /** Grille 30 s : écart de 2 px au lieu de 3. */
  dense?: boolean
  style?: React.CSSProperties
}

/** Grille de carrés (1 carré = 1 min ou 30 s). */
export function Waffle({ cells, columns = 29, dense = false, style }: WaffleProps) {
  return (
    <div
      className={dense ? 'rcp-waf rcp-w30' : 'rcp-waf'}
      style={{ gridTemplateColumns: `repeat(${columns},1fr)`, ...style }}
      aria-hidden
    >
      {cells.map((cell, index) => (
        <i
          key={index}
          style={{ background: cell.color, opacity: cell.opacity ?? 1 }}
        />
      ))}
    </div>
  )
}
