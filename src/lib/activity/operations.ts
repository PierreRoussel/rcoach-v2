const WORKOUT_ACTIVITY_FIELDS = `
  workout_id
  sport_key
  sport_label
  format
  entry
  moving_seconds
  distance_m
  details
  workout {
    started_at
    feedback {
      perceived_effort
    }
  }
`

/** La table est-elle déployée ? Le suivi des autres sports ne s'affiche pas sans elle. */
export const PROBE_WORKOUT_ACTIVITIES = `
  query ProbeWorkoutActivities {
    workout_activities(limit: 1) {
      workout_id
    }
  }
`

export const LIST_WORKOUT_ACTIVITIES = `
  query ListWorkoutActivities($workoutIds: [uuid!]!) {
    workout_activities(where: { workout_id: { _in: $workoutIds } }) {
      ${WORKOUT_ACTIVITY_FIELDS}
    }
  }
`

/** Séances précédentes du même sport, la plus récente d'abord. */
export const LIST_PREVIOUS_ACTIVITIES = `
  query ListPreviousActivities($userId: uuid!, $sportKey: String!, $label: String_comparison_exp!, $before: timestamptz!, $limit: Int!) {
    workout_activities(
      where: {
        user_id: { _eq: $userId }
        sport_key: { _eq: $sportKey }
        sport_label: $label
        workout: { started_at: { _lt: $before } }
      }
      order_by: { workout: { started_at: desc } }
      limit: $limit
    ) {
      ${WORKOUT_ACTIVITY_FIELDS}
    }
  }
`

/** Ajoute le cardio au détail, sans toucher au reste. */
export const SAVE_ACTIVITY_HEART_RATE = `
  mutation SaveActivityHeartRate($workoutId: uuid!, $details: jsonb!) {
    update_workout_activities(where: { workout_id: { _eq: $workoutId } }, _append: { details: $details }) {
      affected_rows
    }
  }
`
