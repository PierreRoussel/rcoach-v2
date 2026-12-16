import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate } from '@tanstack/react-router'

import type {
  ExercisePickerNavigationState,
  PickedExercise,
} from '@/lib/workout/exercise-picker-session'
import {
  getCurrentExerciseMergeMap,
  resolveMergeRoot,
} from '@/lib/workout/exercise-merge-map'
import { scrollToWorkoutExercise } from '@/lib/workout/scroll-to-exercise'

type ApplyExercisePickerNavigationStateOptions = {
  onAdd?: (exercise: PickedExercise) => void
  onAdds?: (exercises: PickedExercise[]) => void
}

export function useApplyExercisePickerNavigationState(
  onAddOrOptions?: ((exercise: PickedExercise) => void) | ApplyExercisePickerNavigationStateOptions,
) {
  const location = useLocation()
  const navigate = useNavigate()
  const options =
    typeof onAddOrOptions === 'function'
      ? { onAdd: onAddOrOptions }
      : (onAddOrOptions ?? {})
  const onAddRef = useRef(options.onAdd)
  const onAddsRef = useRef(options.onAdds)
  onAddRef.current = options.onAdd
  onAddsRef.current = options.onAdds
  const appliedRef = useRef<string | null>(null)

  useLayoutEffect(() => {
    const navState = location.state as ExercisePickerNavigationState | null | undefined
    // Ajouts en attente dans l'historique de navigation : ids fusionnés depuis → racine.
    const mergeMap = getCurrentExerciseMergeMap()
    const pendingAdds = navState?.exercisePickerAdds?.map((exercise) => {
      const root = resolveMergeRoot(exercise.id, mergeMap)
      return root === exercise.id ? exercise : { ...exercise, id: root }
    })
    const scrollToLineKey =
      navState?.scrollToLineKey ?? pendingAdds?.[pendingAdds.length - 1]?.lineKey

    if (!pendingAdds?.length && !scrollToLineKey) {
      return
    }

    const applyKey = `${location.pathname}:${pendingAdds?.map((exercise) => exercise.lineKey ?? exercise.id).join(',') ?? ''}:${scrollToLineKey ?? ''}`
    if (appliedRef.current === applyKey) {
      return
    }
    appliedRef.current = applyKey

    if (pendingAdds?.length) {
      if (onAddsRef.current) {
        onAddsRef.current(pendingAdds)
      } else if (onAddRef.current) {
        for (const exercise of pendingAdds) {
          onAddRef.current(exercise)
        }
      }
    }

    void navigate({
      to: location.pathname,
      search: location.search,
      replace: true,
      state: {},
    })

    if (!scrollToLineKey) {
      return
    }

    return scrollToWorkoutExercise(scrollToLineKey)
  }, [location.pathname, location.search, location.state, navigate])
}
