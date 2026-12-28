import { useMemo } from 'react'

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { useExerciseDisplayName } from '@/hooks/useExerciseDisplayName'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { getExerciseDemoFileUrl } from '@/lib/storage/exercise-demo'
import type { ActiveExerciseEntry } from '@/lib/workout/active-store'

type CoachExerciseDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  exercise: ActiveExerciseEntry | null
}

export function CoachExerciseDrawer({
  open,
  onOpenChange,
  exercise,
}: CoachExerciseDrawerProps) {
  const { nhost } = useAuth()
  const overlay = exercise?.coachOverlay
  const displayName = useExerciseDisplayName(
    exercise?.exerciseName,
    exercise?.exerciseNameFr,
    exercise?.exerciseId,
  )

  const illustrationFileId = overlay?.illustrationFileId
  const imageUrl = useMemo(() => {
    if (!illustrationFileId) {
      return null
    }
    return getExerciseDemoFileUrl(nhost, illustrationFileId)
  }, [nhost, illustrationFileId])

  if (!exercise || !overlay) {
    return null
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[92vh]">
        <DrawerHeader className="text-left">
          <DrawerTitle>{displayName}</DrawerTitle>
          <DrawerDescription className="sr-only">
            Consignes du coach pour cet exercice
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-4 overflow-y-auto px-5 pb-8">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt=""
              className="aspect-[4/3] w-full rounded-[20px] object-cover"
              loading="lazy"
              decoding="async"
            />
          ) : null}
          {overlay.coachComment ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-text">
              {overlay.coachComment}
            </p>
          ) : null}
          {!overlay.coachComment && !imageUrl ? (
            <p className="text-sm text-text2">Aucune consigne coach pour cet exercice.</p>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  )
}