import { useState } from 'react'

import { getExerciseTrackingKind } from '@/lib/workout/exercise-tracking'
import { lineKeyOf } from '@/lib/workout/line-key'

type AddedLoadLine = {
  lineKey?: string | null
  exerciseName: string
  equipment?: string | null
  trackingMode?: string | null
  sets: ReadonlyArray<{ weightKg?: number | null; completedAt?: string | null }>
}

type OpenSet = { weightKg?: number | null; completedAt?: string | null }

function hasOpenAddedLoad(set: OpenSet): boolean {
  return !set.completedAt && set.weightKg != null
}

/** Lest retiré des séries restantes ; une série validée garde le sien. */
export function clearAddedLoad<T extends OpenSet>(sets: readonly T[]): T[] {
  return sets.map((set) => (hasOpenAddedLoad(set) ? { ...set, weightKg: null } : set))
}

/** Colonne « + kg » des exercices au poids du corps : choix de l'utilisateur, ou lest déjà saisi. */
export function useAddedLoadColumn(lines: readonly AddedLoadLine[]) {
  const [openedKeys, setOpenedKeys] = useState<ReadonlySet<string>>(new Set())

  function isVisible(index: number): boolean {
    const line = lines[index]
    return (
      line != null &&
      getExerciseTrackingKind({ ...line, name: line.exerciseName }) === 'bodyweight' &&
      (openedKeys.has(lineKeyOf(line, index)) || line.sets.some((set) => (set.weightKg ?? 0) > 0))
    )
  }

  /** Action du menu ; null si elle ne changerait rien. */
  function actionFor(index: number): 'add' | 'remove' | null {
    const line = lines[index]
    if (!line || getExerciseTrackingKind({ ...line, name: line.exerciseName }) !== 'bodyweight') {
      return null
    }
    if (!isVisible(index)) return 'add'
    return openedKeys.has(lineKeyOf(line, index)) || line.sets.some(hasOpenAddedLoad)
      ? 'remove'
      : null
  }

  function setOpened(index: number, opened: boolean) {
    const line = lines[index]
    if (!line) return
    const key = lineKeyOf(line, index)
    setOpenedKeys((current) => {
      const next = new Set(current)
      if (opened) next.add(key)
      else next.delete(key)
      return next
    })
  }

  return { isVisible, actionFor, setOpened }
}
