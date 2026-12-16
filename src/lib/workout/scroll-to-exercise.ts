import { scrollElementIntoViewWhenReady } from '@/lib/stats/scroll-to-featured'

export const WORKOUT_EXERCISE_SELECTOR_ATTR = 'data-workout-exercise-id'

/** Les lignes portent leur `lineKey` dans cet attribut (même mouvement plusieurs fois). */
export function getWorkoutExerciseElement(lineKey: string) {
  return document.querySelector(
    `[${WORKOUT_EXERCISE_SELECTOR_ATTR}="${CSS.escape(lineKey)}"]`,
  ) as HTMLElement | null
}

export function scrollToWorkoutExercise(
  lineKey: string,
  options?: Parameters<typeof scrollElementIntoViewWhenReady>[1],
) {
  return scrollElementIntoViewWhenReady(() => getWorkoutExerciseElement(lineKey), {
    behavior: 'smooth',
    block: 'center',
    ...options,
  })
}
