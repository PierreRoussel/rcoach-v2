import type { FeedTimelinePoint } from '@/lib/social/feed-post'

/** En dessous, la courbe ne dit rien (deux points aux coins) : la tuile s'en passe. */
export const FEED_CURVE_MIN_POINTS = 3

export type FeedCurveGeometry = {
  linePath: string
  areaPath: string
  /** Records et dernier point : seuls repères dessinés, pour ne pas noyer la ligne. */
  markers: Array<{ x: number; y: number; isRecord: boolean; isLast: boolean }>
}

/**
 * Courbe du tonnage cumulé de la tuile « Jauges » : ligne pleine et aire sous la courbe,
 * plus lisibles qu'un nuage de points sur une petite hauteur.
 */
export function buildFeedCurve(
  points: FeedTimelinePoint[],
  width: number,
  height: number,
  inset = 4,
): FeedCurveGeometry | null {
  if (points.length < FEED_CURVE_MIN_POINTS) {
    return null
  }
  const total = Math.max(1, points[points.length - 1].cumulative)
  const pitch = (width - inset * 2) / (points.length - 1)
  const coords = points.map((point, index) => ({
    x: round(inset + index * pitch),
    y: round(height - inset - (Math.max(0, point.cumulative) / total) * (height - inset * 2)),
    isRecord: point.isRecord,
  }))
  const linePath = coords
    .map((coord, index) => `${index === 0 ? 'M' : 'L'}${coord.x} ${coord.y}`)
    .join(' ')
  const first = coords[0]
  const last = coords[coords.length - 1]
  const areaPath = `${linePath} L${last.x} ${height} L${first.x} ${height} Z`
  const markers = coords
    .map((coord, index) => ({ ...coord, isLast: index === coords.length - 1 }))
    .filter((coord) => coord.isRecord || coord.isLast)

  return { linePath, areaPath, markers }
}

function round(value: number) {
  return Math.round(value * 10) / 10
}
