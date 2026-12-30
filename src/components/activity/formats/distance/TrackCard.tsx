import { useQuery } from '@tanstack/react-query'
import { Share2 } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'

import { TRACK_ELSEWHERE } from '@/components/activity/formats/distance/track-text'
import { TrackShape } from '@/components/activity/formats/distance/TrackShape'
import { Button } from '@/components/ui/button'
import { drawTrack } from '@/lib/activity/gps/drawing'
import { readTrack } from '@/lib/activity/gps/files'
import type { WorkoutActivity } from '@/lib/activity/types'

const TrackShareDrawer = lazy(() => import('@/components/activity/formats/distance/TrackShareDrawer'))

const WIDTH = 320
const HEIGHT = 200

/** Tracé lu sur ce téléphone, sans carte, et son partage en image. */
export default function TrackCard({ id, activity }: { id: string; activity: WorkoutActivity }) {
  const { data: segments, isPending } = useQuery({
    queryKey: ['gps-track', id],
    queryFn: () => readTrack(id, activity.sport_key),
    networkMode: 'always',
    staleTime: Infinity,
    retry: false,
  })
  const [sharing, setSharing] = useState(false)
  const drawing = useMemo(() => (segments ? drawTrack(segments, WIDTH, HEIGHT) : null), [segments])

  if (isPending) return <div className="h-[290px] rounded-[20px] bg-surface" aria-hidden />
  if (!drawing || !segments) return <p className="text-center text-sm text-text2">{TRACK_ELSEWHERE}</p>
  return (
    <section className="space-y-4 rounded-[20px] bg-surface p-5" aria-label="Ton tracé">
      <TrackShape drawing={drawing} width={WIDTH} height={HEIGHT} color="var(--sport)" stroke={5} ends />
      <Button type="button" variant="soft" className="w-full bg-surface2" onClick={() => setSharing(true)}>
        <Share2 className="size-4" aria-hidden />
        Partager
      </Button>
      {sharing ? (
        <Suspense fallback={null}>
          <TrackShareDrawer open={sharing} onOpenChange={setSharing} segments={segments} activity={activity} />
        </Suspense>
      ) : null}
    </section>
  )
}
