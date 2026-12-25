/** Séances de test : `line('Pull Up', [12, [5, 20]])` = 12 reps, puis 5 reps à 20 kg. */
import type { WorkoutSummary } from '@/lib/graphql/operations'

type Line = WorkoutSummary['workout_exercises'][number]
type WorkoutSet = Line['sets'][number]
type SetFixture = number | [reps: number, weightKg: number] | Partial<WorkoutSet>

export function line(
  name: string,
  sets: SetFixture[],
  options: Partial<Omit<Line, 'exercise' | 'sets'>> & { exercise?: Partial<Line['exercise']> } = {},
): Line {
  const { exercise, ...rest } = options
  return {
    id: `line-${name}`,
    equipment: 'bodyweight',
    tracking_mode: null,
    ...rest,
    exercise: {
      id: name,
      name,
      muscle_group: 'back',
      equipment: 'bodyweight',
      is_public: true,
      ...exercise,
    },
    sets: sets.map((set, index) => ({
      id: `${name}-${index}`,
      set_index: index,
      set_type: 'normal',
      weight_kg: Array.isArray(set) ? set[1] : null,
      reps: Array.isArray(set) ? set[0] : typeof set === 'number' ? set : null,
      rpe: null,
      ...(typeof set === 'object' && !Array.isArray(set) ? set : null),
    })),
  }
}

export function workout(startedAt: string, ...lines: Line[]): WorkoutSummary {
  return {
    id: startedAt,
    title: 'Séance',
    started_at: startedAt,
    ended_at: startedAt,
    workout_exercises: lines,
  }
}
