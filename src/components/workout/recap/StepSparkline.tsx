import { RC } from './colors'

type StepSparklineProps = {
  values: number[]
  width?: number
  height?: number
}

/** Courbe en escalier (max estimé sur 6 mois), point final blanc. */
export function StepSparkline({ values, width = 128, height = 52 }: StepSparklineProps) {
  if (values.length === 0) {
    return null
  }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const step = values.length > 1 ? Math.min(20, width / values.length) : width
  const yOf = (value: number) => height - 6 - ((value - min) / span) * (height - 12)
  let d = ''
  values.forEach((value, index) => {
    const x = index * step
    const y = yOf(value).toFixed(2)
    d += index === 0 ? `M0,${y}` : `H${x}V${y}`
  })
  d += `H${width}`

  return (
    <svg width={width} height={height} style={{ marginTop: 'auto', overflow: 'visible' }} aria-hidden>
      <path d={d} fill="none" style={{ stroke: RC.gold }} strokeWidth={2} />
      <circle
        cx={width}
        cy={yOf(values[values.length - 1])}
        r={3.5}
        style={{ fill: RC.text, stroke: 'var(--recap-tile)' }}
        strokeWidth={2}
      />
    </svg>
  )
}
