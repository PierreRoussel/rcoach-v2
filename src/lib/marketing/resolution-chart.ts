import type { ResolutionSimulation } from '@/lib/marketing/resolution-simulator'

export type ChartPoint = { x: number; y: number; week: number }

export type ChartGeometry = {
  linePath: string
  areaPath: string
  targetY: number
  end: ChartPoint
  milestones: ChartPoint[]
}

const PAD_X = 8
const PAD_Y = 12

/**
 * Géométrie SVG de la courbe simulée : x = semaines, y = valeur (le haut du graphe est
 * toujours l'objectif, que la valeur monte — force — ou descende — poids).
 */
export function buildChartGeometry(
  simulation: Pick<ResolutionSimulation, 'points' | 'startValue' | 'targetValue' | 'milestones' | 'weeks'>,
  width: number,
  height: number,
): ChartGeometry {
  const { points, startValue, targetValue } = simulation
  const lastWeek = Math.max(1, simulation.weeks)
  const span = targetValue - startValue || 1

  const toPoint = (week: number, value: number): ChartPoint => {
    const progress = (value - startValue) / span
    return {
      week,
      x: PAD_X + (week / lastWeek) * (width - PAD_X * 2),
      y: height - PAD_Y - progress * (height - PAD_Y * 2),
    }
  }

  const chartPoints = points.map((point) => toPoint(point.week, point.value))
  const linePath = chartPoints
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ')
  const first = chartPoints[0]!
  const end = chartPoints[chartPoints.length - 1]!
  const areaPath = `${linePath} L${end.x.toFixed(1)} ${height} L${first.x.toFixed(1)} ${height} Z`

  const milestones = simulation.milestones
    .filter((milestone) => milestone.week > 0 && milestone.week < lastWeek)
    .map((milestone) => {
      const point = points.find((p) => p.week === milestone.week)
      return point ? toPoint(point.week, point.value) : null
    })
    .filter((point): point is ChartPoint => point != null)

  return {
    linePath,
    areaPath,
    targetY: toPoint(lastWeek, targetValue).y,
    end,
    milestones,
  }
}
