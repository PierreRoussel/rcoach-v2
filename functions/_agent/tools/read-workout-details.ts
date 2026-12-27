import { graphqlAsUser } from '../../_exercise/hasura.ts'
import { BoundsError } from '../bounds.ts'
import type { ToolContext } from './registry.ts'

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

type WorkoutDetailsRow = {
  id: string
  title: string | null
  started_at: string | null
  ended_at: string | null
  notes: string | null
  session_mode: string | null
  workout_exercises: Array<{
    superset_id: number | null
    equipment: string | null
    tracking_mode: string | null
    notes: string | null
    skipped: boolean | null
    exercise: {
      id: string
      name: string
      name_fr: string | null
      muscle_group: string | null
    } | null
    sets: Array<{
      set_index: number
      set_type: string | null
      weight_kg: number | null
      reps: number | null
      rpe: number | null
      duration_seconds: number | null
      distance_km: number | null
    }>
  }>
}

/** Détail d'une séance terminée ; sans `workout_id`, la plus récente. */
export async function runGetWorkoutDetails(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const workoutId = args.workout_id ?? null
  if (workoutId !== null && (typeof workoutId !== 'string' || !UUID_PATTERN.test(workoutId))) {
    throw new BoundsError(400, 'workout_id invalide.')
  }

  // user_id explicite : le rôle user voit aussi les séances de ses amis et de ses athlètes.
  const data = await graphqlAsUser<{ workouts: WorkoutDetailsRow[] }>(
    `query AgentWorkoutDetails($where: workouts_bool_exp!) {
      workouts(where: $where, order_by: { ended_at: desc }, limit: 1) {
        id
        title
        started_at
        ended_at
        notes
        session_mode
        workout_exercises(order_by: { sort_order: asc }) {
          superset_id
          equipment
          tracking_mode
          notes
          skipped
          exercise {
            id
            name
            name_fr
            muscle_group
          }
          sets(order_by: { set_index: asc }) {
            set_index
            set_type
            weight_kg
            reps
            rpe
            duration_seconds
            distance_km
          }
        }
      }
    }`,
    ctx.userId,
    {
      where: {
        user_id: { _eq: ctx.userId },
        ended_at: { _is_null: false },
        ...(workoutId ? { id: { _eq: workoutId } } : {}),
      },
    },
  )

  const workout = data.workouts[0]
  if (!workout) {
    throw new BoundsError(404, 'Séance introuvable.')
  }

  const { workout_exercises, ...session } = workout
  return {
    workout: {
      ...session,
      exercises: workout_exercises.map(({ exercise, sets, ...line }) => ({
        exercise_id: exercise?.id ?? null,
        name: exercise?.name_fr ?? exercise?.name ?? null,
        muscle_group: exercise?.muscle_group ?? null,
        ...line,
        sets,
      })),
    },
  }
}
