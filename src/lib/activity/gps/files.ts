import type { NhostClient } from '@nhost/nhost-js'

import { maxSpeed } from '@/lib/activity/gps/sports'
import { Track, type TrackSegment } from '@/lib/activity/gps/track'
import { hasTracker, tracker } from '@/lib/activity/gps/tracker'
import { LIST_WORKOUT_ACTIVITIES } from '@/lib/activity/operations'
import type { WorkoutActivity } from '@/lib/activity/types'
import { graphqlRequest } from '@/lib/graphql/request'

/** Dessin gardé sur ce téléphone ; null s'il n'y est pas (autre appareil, tracé effacé). */
export async function readTrack(id: string, sportKey: string): Promise<TrackSegment[] | null> {
  if (!hasTracker()) return null
  const { text } = await tracker().read({ sessionId: id, from: 0 })
  const track = new Track(maxSpeed(sportKey))
  for (const line of text.split('\n')) track.push(line)
  const segments = track.segments.filter(({ points }) => points.length > 1)
  return segments.length > 0 ? segments : null
}

/** Rend de quoi effacer le tracé d'une séance, à appeler une fois la séance supprimée. */
export async function trackEraser(nhost: NhostClient, workoutId: string): Promise<() => void> {
  if (!hasTracker()) return () => undefined
  const data = await graphqlRequest<{ workout_activities: Array<Pick<WorkoutActivity, 'details'>> }>(
    nhost,
    LIST_WORKOUT_ACTIVITIES,
    { workoutIds: [workoutId] },
  ).catch(() => null)
  const id = data?.workout_activities[0]?.details.track
  return () => {
    if (typeof id === 'string') void tracker().remove({ sessionId: id }).catch(() => undefined)
  }
}

export async function clearTracks(): Promise<void> {
  if (hasTracker()) await tracker().clear()
}
