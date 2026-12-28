import { useMemo, useState } from 'react'

import {
  getMuscleFallbackPosterPath,
  getPublicExerciseDemoFileUrl,
} from '@/lib/storage/exercise-demo'
import { cn } from '@/lib/utils'

type PublicExerciseDemoProps = {
  name: string
  muscleGroup: string
  contentStatus: string
  demoFileId: string | null
  demoPosterFileId: string | null
  className?: string
}

export function PublicExerciseDemo({
  name,
  muscleGroup,
  contentStatus,
  demoFileId,
  demoPosterFileId,
  className,
}: PublicExerciseDemoProps) {
  const [videoFailed, setVideoFailed] = useState(false)
  const demoUrl = useMemo(
    () => getPublicExerciseDemoFileUrl(demoFileId),
    [demoFileId],
  )
  const posterUrl = useMemo(
    () => getPublicExerciseDemoFileUrl(demoPosterFileId),
    [demoPosterFileId],
  )
  const fallbackPoster = getMuscleFallbackPosterPath(muscleGroup)
  const showVideo = Boolean(demoUrl) && contentStatus === 'ready' && !videoFailed

  return (
    <div
      className={cn(
        'relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-surface2',
        className,
      )}
    >
      {showVideo ? (
        <video
          className="size-full object-cover"
          src={demoUrl!}
          poster={posterUrl ?? fallbackPoster}
          muted
          playsInline
          loop
          autoPlay
          aria-label={`Démonstration ${name}`}
          onError={() => setVideoFailed(true)}
        />
      ) : (
        <img
          src={posterUrl ?? fallbackPoster}
          alt={`Illustration ${name}`}
          className="size-full object-cover"
          loading="lazy"
          decoding="async"
        />
      )}
    </div>
  )
}