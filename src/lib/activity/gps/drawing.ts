import { distanceBetween, type LatLng, type TrackSegment } from '@/lib/activity/gps/track'

export const segmentLength = (points: readonly LatLng[]) =>
  points.reduce((sum, point, index) => sum + (index === 0 ? 0 : distanceBetween(points[index - 1]!, point)), 0)

export const trackLength = (segments: readonly TrackSegment[]) =>
  segments.reduce((sum, { points }) => sum + segmentLength(points), 0)

/** Retire `meters` au début ; le dernier trait est coupé net, pas arrondi au point suivant. */
function trimStart(segments: readonly TrackSegment[], meters: number): TrackSegment[] {
  let left = meters
  const kept: TrackSegment[] = []
  for (const segment of segments) {
    if (left <= 0) {
      kept.push(segment)
      continue
    }
    const { points } = segment
    let index = 1
    for (; index < points.length; index += 1) {
      const from = points[index - 1]!
      const to = points[index]!
      const step = distanceBetween(from, to)
      if (step > left) {
        const ratio = left / step
        const cut = { lat: from.lat + (to.lat - from.lat) * ratio, lng: from.lng + (to.lng - from.lng) * ratio }
        kept.push({ ...segment, points: [cut, ...points.slice(index)] })
        left = 0
        break
      }
      left -= step
    }
  }
  return kept
}

const reversed = (segments: readonly TrackSegment[]) =>
  segments.map((segment) => ({ ...segment, points: [...segment.points].reverse() })).reverse()

/** Longueur cachée à chaque bout, et sortie minimale pour qu'il reste quelque chose à montrer. */
export const HIDDEN_METERS = 200
const MIN_METERS = 1_000

/**
 * Tracé sans les abords du départ et de l'arrivée : ni les premiers et derniers mètres, ni aucun
 * autre passage dans ces deux zones (une boucle repasse souvent devant chez soi).
 * Null si la sortie est trop courte pour cacher quoi que ce soit.
 */
export function hideEnds(segments: readonly TrackSegment[]): TrackSegment[] | null {
  const start = segments[0]?.points[0]
  const end = segments.at(-1)?.points.at(-1)
  if (!start || !end || trackLength(segments) < MIN_METERS) return null
  const trimmed = reversed(trimStart(reversed(trimStart(segments, HIDDEN_METERS)), HIDDEN_METERS))
  const near = (point: LatLng) =>
    distanceBetween(point, start) < HIDDEN_METERS || distanceBetween(point, end) < HIDDEN_METERS
  const kept = trimmed.flatMap((segment) => {
    const parts: TrackSegment[] = []
    let current: LatLng[] = []
    for (const point of segment.points) {
      if (near(point)) {
        parts.push({ ...segment, points: current })
        current = []
      } else current.push(point)
    }
    return [...parts, { ...segment, points: current }]
  })
  const visible = kept.filter(({ points }) => points.length > 1)
  return visible.length > 0 ? visible : null
}

export type TrackPath = { d: string; estimated: boolean }
export type TrackDrawing = { paths: TrackPath[]; start: [number, number]; end: [number, number] }

/** Au-delà, l'œil ne voit plus la différence et l'image devient lourde. */
const MAX_POINTS = 900

/** Tracé centré dans un cadre, sans carte ni échelle : le nord reste en haut. */
export function drawTrack(segments: readonly TrackSegment[], width: number, height: number, padding = 12): TrackDrawing {
  const all = segments.flatMap(({ points }) => points)
  const lats = all.map(({ lat }) => lat)
  const lngs = all.map(({ lng }) => lng)
  const bounds = (values: number[]) => values.reduce(([min, max], value) => [Math.min(min, value), Math.max(max, value)], [Infinity, -Infinity])
  const [south, north] = bounds(lats) as [number, number]
  const [west, east] = bounds(lngs) as [number, number]
  const squeeze = Math.cos((((south + north) / 2) * Math.PI) / 180)
  const spanX = (east - west) * squeeze
  const spanY = north - south
  const scale = Math.min((width - 2 * padding) / (spanX || 1e-9), (height - 2 * padding) / (spanY || 1e-9))
  const left = (width - spanX * scale) / 2
  const top = (height - spanY * scale) / 2
  const place = ({ lat, lng }: LatLng): [number, number] => [
    Math.round((left + (lng - west) * squeeze * scale) * 10) / 10,
    Math.round((top + (north - lat) * scale) * 10) / 10,
  ]
  const every = Math.max(1, Math.ceil(all.length / MAX_POINTS))
  return {
    paths: segments.map(({ points, estimated }) => ({
      d: `M${points
        .filter((_, index) => index % every === 0 || index === points.length - 1)
        .map((point) => place(point).join(' '))
        .join('L')}`,
      estimated: Boolean(estimated),
    })),
    start: place(all[0]!),
    end: place(all.at(-1)!),
  }
}
