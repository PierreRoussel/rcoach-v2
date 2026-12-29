import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'

function repsLabel(sets: ProgramTemplateSnapshot['exercises'][number]['sets']): string {
  const work = sets.filter((set) => set.setType !== 'warmup')
  const [first] = work
  if (!first) return ''
  const amount = first.durationSeconds
    ? first.durationSeconds >= 120 && first.durationSeconds % 60 === 0
      ? `${first.durationSeconds / 60}\u00a0min`
      : `${first.durationSeconds}\u00a0s`
    : first.reps
      ? `${first.reps}\u00a0rép.`
      : ''
  if (!amount) return `${work.length}\u00a0${work.length > 1 ? 'séries' : 'série'}`
  return work.length > 1 ? `${work.length}\u00a0× ${amount}` : amount
}

export type ProgramLine = { exerciseId: string; name: string; detail: string }

/** « Au programme ». Un EMOM se lit minute par minute. */
export function programLines(
  snapshot: ProgramTemplateSnapshot | null,
): ProgramLine[] {
  if (!snapshot) return []
  if (snapshot.sessionMode === 'emom') {
    const count = snapshot.exercises.length
    const total = snapshot.emomTotalMinutes
    return snapshot.exercises.map((exercise, index) => ({
      exerciseId: exercise.exerciseId,
      name: exercise.exerciseName,
      detail: [
        count > 1 ? `minute ${index + 1}${total && total > count ? `, puis toutes les ${count} min` : ''}` : 'chaque minute',
        exercise.sets[0]?.reps ? `${exercise.sets[0].reps}\u00a0rép.` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    }))
  }
  return snapshot.exercises.map((exercise) => ({
    exerciseId: exercise.exerciseId,
    name: exercise.exerciseName,
    detail: repsLabel(exercise.sets),
  }))
}
