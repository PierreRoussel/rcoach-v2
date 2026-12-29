import type { PlannedLoadsByDate } from '@/lib/schedule/planned-loads'

export type ProfileRole = 'athlete' | 'coach' | 'both' | 'admin'

export type Profile = {
  id: string
  display_name: string
  avatar_url: string | null
  friend_code?: string | null
  role: ProfileRole
  unit_system: 'kg' | 'lb'
  rpe_enabled: boolean
  exercise_locale?: 'fr' | 'en'
  onboarding_completed_at?: string | null
  is_premium?: boolean
  goal_coaching_reminders_enabled?: boolean
  created_at: string
}

export type SubscriptionTier = 'free' | 'premium'

export type SubscriptionStatus = 'active' | 'trialing' | 'canceled' | 'past_due'

export type BillingPeriod = 'monthly' | 'annual'

export type SubscriptionProvider = 'none' | 'play' | 'stripe' | 'revenuecat'

export type Subscription = {
  id: string
  user_id: string
  tier: SubscriptionTier
  status: SubscriptionStatus
  billing_period: BillingPeriod | null
  current_period_end: string | null
  provider: SubscriptionProvider
  provider_ref: string | null
  trial_consumed_at: string | null
  created_at: string
  updated_at: string
}

export type CancellationFeedbackInput = {
  reason?: string | null
  comment?: string | null
}

export type Exercise = {
  id: string
  name: string
  name_fr?: string | null
  muscle_group: string | null
  secondary_muscle_groups?: string[] | null
  equipment: string | null
  equipment_options?: string[] | null
  is_public: boolean
  tracking_mode?: string | null
  description_fr?: string | null
  description_en?: string | null
  coaching_cues?: unknown
  demo_file_id?: string | null
  demo_poster_file_id?: string | null
  content_status?: string | null
  content_source?: string | null
  created_by?: string | null
  /** Copie locale : exercice public d'origine. */
  forked_from_id?: string | null
  fork_status?: 'pending' | 'approved' | 'rejected' | null
}

export type WorkoutSummary = {
  id: string
  title: string
  started_at: string
  ended_at: string | null
  share_token?: string | null
  workout_template_id?: string | null
  /** Séance allégée (lisible par son auteur seulement). */
  adjustment?: { level: string } | null
  workout_exercises: Array<{
    id: string
    equipment?: string | null
    tracking_mode?: string | null
    exercise: {
      id: string
      name: string
      name_fr?: string | null
      muscle_group: string | null
      secondary_muscle_groups?: string[] | null
      equipment: string | null
      is_public?: boolean
      forked_from?: { name: string; is_public: boolean } | null
    } | null
    sets: Array<{
      /** Seulement dans les requêtes de statistiques. */
      id?: string
      set_index: number
      weight_kg: number | null
      reps: number | null
      set_type: string
      rpe: number | null
      duration_seconds?: number | null
      distance_km?: number | null
    }>
  }>
}

export type WorkoutHeaderSummary = Pick<
  WorkoutSummary,
  'id' | 'title' | 'started_at' | 'ended_at' | 'workout_template_id'
>

export type CalendarWorkoutSummary = WorkoutHeaderSummary & {
  /** Séance coach réalisée (lien vers program_sessions). */
  program_session_id?: string | null
}

export type WorkoutTemplateSet = {
  set_index: number
  weight_kg: number | null
  reps: number | null
  rest_seconds: number
  set_type?: string
  duration_seconds?: number | null
  target_rpe?: number | null
  reps_max?: number | null
  tempo?: string | null
  target_percent_1rm?: number | null
  is_amrap?: boolean | null
  distance_m?: number | null
}

export type WorkoutTemplateExercise = {
  id: string
  sort_order: number
  exercise_id?: string | null
  equipment?: string | null
  tracking_mode?: string | null
  superset_id?: number | null
  default_rest_seconds?: number
  target_reps?: number | null
  target_weight_kg?: number | null
  emom_group_id?: number | null
  notes?: string | null
  /** Null when Hasura hides a private catalog exercise the user cannot select. */
  exercise: Exercise | null
  workout_template_sets: WorkoutTemplateSet[]
}

export type WorkoutTemplate = {
  id: string
  name: string
  folder_name?: string | null
  created_at: string
  updated_at: string
  default_rest_seconds: number
  source_workout_id?: string | null
  share_token?: string | null
  session_mode?: string | null
  emom_interval_seconds?: number | null
  emom_total_minutes?: number | null
  /** `personal` (app athlète) ou `coach` (bibliothèque de programmes). */
  scope?: WorkoutTemplateScope | null
  workout_template_exercises: WorkoutTemplateExercise[]
}

export type WorkoutTemplateScope = 'personal' | 'coach'

export type SharedWorkoutTemplate = WorkoutTemplate & {
  user: { display_name: string } | null
}

export type WorkoutDetail = Omit<WorkoutSummary, 'workout_exercises'> & {
  notes: string | null
  share_token?: string | null
  workout_exercises: Array<{
    id: string
    sort_order: number
    equipment?: string | null
    tracking_mode?: string | null
    exercise: {
      id: string
      name: string
      name_fr?: string | null
      muscle_group: string | null
      secondary_muscle_groups?: string[] | null
      equipment: string | null
      is_public?: boolean
      forked_from?: { name: string; is_public: boolean } | null
    } | null
    sets: Array<{
      /** Seulement dans les requêtes de statistiques. */
      id?: string
      set_index: number
      weight_kg: number | null
      reps: number | null
      set_type: string
      duration_seconds: number | null
      distance_km: number | null
      rpe: number | null
    }>
  }>
}

export type SharedWorkoutDetail = WorkoutDetail & {
  user: { display_name: string } | null
}

export type ProfileUpdateInput = {
  display_name?: string
  avatar_url?: string | null
  unit_system?: 'kg' | 'lb'
  role?: Exclude<ProfileRole, 'admin'>
  rpe_enabled?: boolean
  exercise_locale?: 'fr' | 'en'
  onboarding_completed_at?: string | null
  goal_coaching_reminders_enabled?: boolean
}

export type FriendshipStatus = 'pending' | 'accepted' | 'declined'

export type Friendship = {
  id: string
  requester_id: string
  addressee_id: string | null
  invited_email: string | null
  status: FriendshipStatus
  created_at: string
  requester?: FriendProfileSummary | null
  addressee?: FriendProfileSummary | null
}

export type FriendProfileSummary = {
  id: string
  display_name: string
  avatar_url: string | null
  friend_code?: string | null
  is_premium?: boolean
  workouts: Array<{ started_at: string }>
  meal_log_entries: Array<{ logged_date: string; calories: number }>
}

export type FriendMotivation = {
  id: string
  sender_id: string
  recipient_id: string
  emoji: string
  message: string
  preset_key: 'fire' | 'muscle' | 'clap' | 'custom'
  read_at: string | null
  hearted_at: string | null
  reply_message: string | null
  sender_reply_seen_at: string | null
  created_at: string
  sender?: {
    id: string
    display_name: string
    avatar_url: string | null
    is_premium?: boolean
  } | null
  recipient?: {
    id: string
    display_name: string
    avatar_url: string | null
    is_premium?: boolean
  } | null
}

export type UserBadge = {
  id: string
  user_id: string
  badge_key: string
  unlocked_at: string
}

export type BadgeDefinitionRow = {
  key: string
  label: string
  description: string
  category: 'discipline' | 'records' | 'volume' | 'sessions'
  tier: 'bronze' | 'silver' | 'gold'
  icon_name: string
  rule_type:
    | 'nutrition_streak'
    | 'workout_streak'
    | 'sessions'
    | 'pr_count'
    | 'volume_kg'
    | 'manual'
  rule_threshold: number | null
  is_active: boolean
  sort_order: number
  unlock_count: number
  unlock_percent: number
  created_at: string
  updated_at: string
}

export type FriendProfileDetail = {
  id: string
  display_name: string
  avatar_url: string | null
  is_premium?: boolean
  user_badges: UserBadge[]
  workouts: WorkoutSummary[]
  meal_log_entries: Array<{ logged_date: string; calories: number }>
}

export type FriendBadgesProfile = {
  id: string
  display_name: string
  avatar_url: string | null
  is_premium?: boolean
  user_badges: UserBadge[]
  workouts: WorkoutSummary[]
}

export const GET_MY_AUTH_USER_LOCALE = `
  query GetMyAuthUserLocale($id: uuid!) {
    user(id: $id) {
      id
      locale
    }
  }
`

export const UPDATE_MY_AUTH_USER_LOCALE = `
  mutation UpdateMyAuthUserLocale($id: uuid!, $locale: String!) {
    updateUser(pk_columns: { id: $id }, _set: { locale: $locale }) {
      id
      locale
    }
  }
`

export const UPDATE_MY_PROFILE = `
  mutation UpdateMyProfile($id: uuid!, $changes: profiles_set_input!) {
    update_profiles_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      display_name
      avatar_url
      role
      unit_system
      rpe_enabled
      exercise_locale
      onboarding_completed_at
      goal_coaching_reminders_enabled
      created_at
    }
  }
`

/** Fallback when goal_coaching_reminders_enabled migration is not deployed yet. */
export const UPDATE_MY_PROFILE_GOAL_COACHING_LEGACY = `
  mutation UpdateMyProfileGoalCoachingLegacy($id: uuid!, $changes: profiles_set_input!) {
    update_profiles_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      display_name
      avatar_url
      role
      unit_system
      rpe_enabled
      exercise_locale
      onboarding_completed_at
      created_at
    }
  }
`

/** Fallback when onboarding_completed_at migration is not deployed yet. */
export const UPDATE_MY_PROFILE_ONBOARDING_LEGACY = `
  mutation UpdateMyProfileOnboardingLegacy($id: uuid!, $changes: profiles_set_input!) {
    update_profiles_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      display_name
      avatar_url
      role
      unit_system
      rpe_enabled
      exercise_locale
      created_at
    }
  }
`

/** Fallback when exercise_locale migration is not deployed yet. */
export const UPDATE_MY_PROFILE_LEGACY = `
  mutation UpdateMyProfileLegacy($id: uuid!, $changes: profiles_set_input!) {
    update_profiles_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      display_name
      avatar_url
      role
      unit_system
      rpe_enabled
      created_at
    }
  }
`

export const LIST_MY_WORKOUTS = `
  query ListMyWorkouts($userId: uuid!) {
    workouts(
      where: { user_id: { _eq: $userId } }
      order_by: { started_at: desc }
      limit: 100
    ) {
      id
      title
      started_at
      ended_at
      share_token
      workout_template_id
      adjustment {
        level
      }
      workout_exercises {
        id
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets {
          set_index
          weight_kg
          reps
          set_type
          rpe
          duration_seconds
          distance_km
        }
      }
    }
  }
`

export const GET_MY_LAST_COMPLETED_WORKOUT = `
  query GetMyLastCompletedWorkout($userId: uuid!) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        ended_at: { _is_null: false }
      }
      order_by: { started_at: desc }
      limit: 1
    ) {
      id
      title
      started_at
      ended_at
      share_token
      workout_template_id
      workout_exercises {
        id
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets {
          set_index
          weight_kg
          reps
          set_type
          rpe
          duration_seconds
          distance_km
        }
      }
    }
  }
`

/** Séances antérieures contenant ces exercices, sans limite : base des records (SPEC-ATH-024). */
export const LIST_EXERCISE_RECORD_HISTORY = `
  query ExerciseRecordHistory($userId: uuid!, $exerciseIds: [uuid!]!, $before: timestamptz!) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        started_at: { _lt: $before }
        workout_exercises: { exercise_id: { _in: $exerciseIds } }
      }
      order_by: { started_at: desc }
    ) {
      id
      title
      started_at
      ended_at
      workout_exercises(where: { exercise_id: { _in: $exerciseIds } }) {
        id
        equipment
        tracking_mode
        exercise {
          id
          name
          muscle_group
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets {
          set_index
          weight_kg
          reps
          set_type
          rpe
          duration_seconds
          distance_km
        }
      }
    }
  }
`

/** Récap de la semaine : semaine et précédente. `user_id` : un coach lit aussi les séances de ses clients. */
export const WEEK_RECAP_WORKOUTS = `
  query WeekRecapWorkouts($userId: uuid!, $start: timestamptz!, $end: timestamptz!) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        ended_at: { _is_null: false }
        started_at: { _gte: $start, _lt: $end }
      }
      order_by: { started_at: asc }
    ) {
      id
      title
      started_at
      ended_at
      workout_exercises {
        id
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets {
          id
          set_index
          weight_kg
          reps
          set_type
          rpe
          duration_seconds
          distance_km
        }
      }
    }
  }
`

export const WEEK_RECAP_MEALS = `
  query WeekRecapMeals($userId: uuid!, $from: date!, $to: date!) {
    meal_log_entries(
      where: { user_id: { _eq: $userId }, logged_date: { _gte: $from, _lte: $to } }
    ) {
      logged_date
      calories
      protein_g
    }
  }
`

/** Récap d'étape d'objectif : séances terminées et jours de repas notés (plus de 0 kcal). */
export const GOAL_STEP_ACTIVITY = `
  query GoalStepActivity(
    $userId: uuid!
    $start: timestamptz!
    $from: date!
    $to: date!
  ) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        ended_at: { _is_null: false }
        started_at: { _gte: $start }
      }
    ) {
      id
    }
    meal_log_entries(
      where: {
        user_id: { _eq: $userId }
        logged_date: { _gte: $from, _lte: $to }
        calories: { _gt: 0 }
      }
      distinct_on: logged_date
      order_by: { logged_date: asc }
    ) {
      logged_date
    }
  }
`

/** Accueil : y a-t-il eu une séance ou un repas (plus de 0 kcal, comme un jour suivi) ? */
export const WEEK_RECAP_ACTIVITY = `
  query WeekRecapActivity(
    $userId: uuid!
    $start: timestamptz!
    $end: timestamptz!
    $from: date!
    $to: date!
  ) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        ended_at: { _is_null: false }
        started_at: { _gte: $start, _lt: $end }
      }
      limit: 1
    ) {
      id
    }
    meal_log_entries(
      where: {
        user_id: { _eq: $userId }
        logged_date: { _gte: $from, _lte: $to }
        calories: { _gt: 0 }
      }
      limit: 1
    ) {
      id
    }
  }
`

/** Effort d'une série déjà enregistrée, donné après coup depuis les statistiques. */
export const UPDATE_SET_RPE = `
  mutation UpdateSetRpe($id: uuid!, $rpe: numeric!) {
    update_sets_by_pk(pk_columns: { id: $id }, _set: { rpe: $rpe }) {
      id
      rpe
    }
  }
`

export const LIST_MY_WORKOUTS_IN_RANGE = `
  query ListMyWorkoutsInRange(
    $userId: uuid!
    $start: timestamptz!
    $end: timestamptz!
  ) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        started_at: { _gte: $start, _lte: $end }
      }
      order_by: { started_at: desc }
    ) {
      id
      title
      started_at
      ended_at
      workout_template_id
      program_session_id
    }
  }
`

export const LIST_MY_WORKOUT_STREAK_DATES = `
  query ListMyWorkoutStreakDates($userId: uuid!, $since: timestamptz!) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        ended_at: { _is_null: false }
        started_at: { _gte: $since }
      }
      order_by: { started_at: desc }
    ) {
      started_at
    }
  }
`

export const WORKOUTS_PAGE_SIZE = 15
export const HISTORY_WORKOUTS_INITIAL_PAGE_SIZE = 4
export const HISTORY_WORKOUTS_LOAD_MORE_PAGE_SIZE = 10

export const LIST_MY_WORKOUTS_PAGE = `
  query ListMyWorkoutsPage($userId: uuid!, $limit: Int!, $offset: Int!) {
    workouts(
      where: { user_id: { _eq: $userId } }
      order_by: { started_at: desc }
      limit: $limit
      offset: $offset
    ) {
      id
      title
      started_at
      ended_at
      share_token
      workout_template_id
      workout_exercises {
        id
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets {
          set_index
          weight_kg
          reps
          set_type
          rpe
          duration_seconds
          distance_km
        }
      }
    }
  }
`

export const LIST_MY_WORKOUTS_STATS_PAGE = `
  query ListMyWorkoutsStatsPage(
    $userId: uuid!
    $limit: Int!
    $offset: Int!
    $start: timestamptz!
    $end: timestamptz!
  ) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        ended_at: { _is_null: false }
        started_at: { _gte: $start, _lte: $end }
      }
      order_by: { started_at: desc }
      limit: $limit
      offset: $offset
    ) {
      id
      title
      started_at
      ended_at
      share_token
      workout_template_id
      adjustment {
        level
      }
      workout_exercises {
        id
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets {
          id
          set_index
          weight_kg
          reps
          set_type
          rpe
          duration_seconds
          distance_km
        }
      }
    }
  }
`

export const LIST_MY_WORKOUTS_STATS_ALL_PAGE = `
  query ListMyWorkoutsStatsAllPage($userId: uuid!, $limit: Int!, $offset: Int!) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        ended_at: { _is_null: false }
      }
      order_by: { started_at: desc }
      limit: $limit
      offset: $offset
    ) {
      id
      title
      started_at
      ended_at
      share_token
      workout_template_id
      adjustment {
        level
      }
      workout_exercises {
        id
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets {
          id
          set_index
          weight_kg
          reps
          set_type
          rpe
          duration_seconds
          distance_km
        }
      }
    }
  }
`

export const GET_MY_PROFILE = `
  query GetMyProfile($userId: uuid!) {
    profiles(where: { id: { _eq: $userId } }, limit: 1) {
      id
      display_name
      avatar_url
      role
      unit_system
      rpe_enabled
      exercise_locale
      friend_code
      is_premium
      onboarding_completed_at
      goal_coaching_reminders_enabled
      created_at
    }
  }
`

/** Fallback when goal_coaching_reminders_enabled migration is not deployed yet. */
export const GET_MY_PROFILE_GOAL_COACHING_LEGACY = `
  query GetMyProfileGoalCoachingLegacy($userId: uuid!) {
    profiles(where: { id: { _eq: $userId } }, limit: 1) {
      id
      display_name
      avatar_url
      role
      unit_system
      rpe_enabled
      exercise_locale
      friend_code
      is_premium
      onboarding_completed_at
      created_at
    }
  }
`

export const GET_MY_AUTH_PROVIDERS = `
  query GetMyAuthProviders {
    authUserProviders {
      providerId
    }
  }
`

export const ENSURE_USER_PROFILE = `
  mutation EnsureUserProfile {
    ensure_user_profile {
      id
    }
  }
`

export const RECORD_LEGAL_CONSENT = `
  mutation RecordLegalConsent {
    record_legal_consent {
      value
    }
  }
`

/** Consentement explicite aux données de santé (art. 9) à l'activation de Health Connect. */
export const RECORD_HEALTH_DATA_CONSENT = `
  mutation RecordHealthDataConsent($granted: Boolean!) {
    record_health_data_consent(args: { p_granted: $granted }) {
      value
    }
  }
`

export const DELETE_MY_ACCOUNT = `
  mutation DeleteMyAccount {
    delete_my_account {
      value
    }
  }
`

export const COMPLETE_MY_ONBOARDING = `
  mutation CompleteMyOnboarding {
    complete_my_onboarding {
      value
    }
  }
`

/** Fallback when onboarding_completed_at migration is not deployed yet. */
export const GET_MY_PROFILE_ONBOARDING_LEGACY = `
  query GetMyProfileOnboardingLegacy($userId: uuid!) {
    profiles(where: { id: { _eq: $userId } }, limit: 1) {
      id
      display_name
      avatar_url
      role
      unit_system
      rpe_enabled
      exercise_locale
      friend_code
      created_at
    }
  }
`

/** Fallback when exercise_locale migration is not deployed yet. */
export const GET_MY_PROFILE_LEGACY = `
  query GetMyProfileLegacy($userId: uuid!) {
    profiles(where: { id: { _eq: $userId } }, limit: 1) {
      id
      display_name
      avatar_url
      role
      unit_system
      rpe_enabled
      created_at
    }
  }
`

export const LIST_PUBLIC_EXERCISES = `
  query ListPublicExercises {
    exercises(
      where: { is_public: { _eq: true } }
      order_by: { name: asc }
    ) {
      id
      name
      name_fr
      muscle_group
      secondary_muscle_groups
      equipment
      equipment_options
      is_public
    }
  }
`

/** Catalogue marketing anonyme (RPC filtrée — rôle public). */
export const LIST_PUBLIC_EXERCISES_CATALOG = `
  query ListPublicExercisesCatalog(
    $muscleGroup: String
    $exerciseId: uuid
    $limit: Int
    $offset: Int
  ) {
    list_public_exercises(
      args: {
        p_muscle_group: $muscleGroup
        p_exercise_id: $exerciseId
        p_limit: $limit
        p_offset: $offset
      }
    ) {
      value
    }
  }
`

export const LIST_ALL_EXERCISES = `
  query ListAllExercises {
    exercises(order_by: { name: asc }) {
      id
      name
      name_fr
      muscle_group
      secondary_muscle_groups
      equipment
      equipment_options
      is_public
      tracking_mode
      description_fr
      demo_poster_file_id
      created_by
      forked_from_id
      fork_status
    }
  }
`

export const LIST_EXERCISE_MERGE_MAP = `
  query ListExerciseMergeMap {
    exercise_merge_map {
      old_id
      new_id
      old_equipment
      old_tracking_mode
    }
  }
`

/** Repli avant migration : colonnes figées absentes. */
export const LIST_EXERCISE_MERGE_MAP_LEGACY = `
  query ListExerciseMergeMapLegacy {
    exercise_merge_map {
      old_id
      new_id
    }
  }
`


export const INSERT_EXERCISE = `
  mutation InsertExercise($object: exercises_insert_input!) {
    insert_exercises_one(object: $object) {
        id
        name
        name_fr
        muscle_group
        secondary_muscle_groups
      equipment
      equipment_options
      is_public
      tracking_mode
      description_fr
      demo_poster_file_id
      content_status
    }
  }
`

export const GET_EXERCISE_CONTENT = `
  query GetExerciseContent($id: uuid!) {
    exercises_by_pk(id: $id) {
        id
        name
        name_fr
        muscle_group
        secondary_muscle_groups
      equipment
      tracking_mode
      description_fr
      coaching_cues
      demo_file_id
      demo_poster_file_id
      content_status
      content_source
    }
  }
`

/** `equipment` juste avant `exercise {` pour le strip line-equipment-schema. */
const LAST_EXERCISE_PERFORMANCE_SELECTION = `
      workout {
        title
        started_at
      }
      equipment
      tracking_mode
      exercise {
        name
        name_fr
        equipment
        muscle_group
        secondary_muscle_groups
        tracking_mode
      }
      sets(order_by: { set_index: asc }) {
        set_index
        set_type
        weight_kg
        reps
        duration_seconds
        distance_km
        rpe
      }
`

/**
 * Dernière perf pour un exercice + appareil (post muscle-equipment).
 * `user_id` obligatoire : les permissions laissent aussi lire les séances des
 * amis et des athlètes coachés.
 */
export const GET_LAST_EXERCISE_PERFORMANCE_FOR_EQUIPMENT = `
  query GetLastExercisePerformanceForEquipment($userId: uuid!, $exerciseId: uuid!, $equipment: String!) {
    workout_exercises(
      where: {
        exercise_id: { _eq: $exerciseId }
        equipment: { _eq: $equipment }
        workout: { user_id: { _eq: $userId }, ended_at: { _is_null: false }, _not: { adjustment: {} } }
      }
      order_by: { workout: { started_at: desc } }
      limit: 1
    ) {
${LAST_EXERCISE_PERFORMANCE_SELECTION}
    }
  }
`

/**
 * Fallback : sans filtre appareil en where (schema legacy ou lignes sans
 * equipment). Le client sélectionne ensuite via pickLastExercisePerformanceRow.
 */
export const GET_LAST_EXERCISE_PERFORMANCE = `
  query GetLastExercisePerformance($userId: uuid!, $exerciseId: uuid!) {
    workout_exercises(
      where: {
        exercise_id: { _eq: $exerciseId }
        workout: { user_id: { _eq: $userId }, ended_at: { _is_null: false }, _not: { adjustment: {} } }
      }
      order_by: { workout: { started_at: desc } }
      limit: 40
    ) {
${LAST_EXERCISE_PERFORMANCE_SELECTION}
    }
  }
`

export const GET_LAST_TEMPLATE_WORKOUT = `
  query GetLastTemplateWorkout($userId: uuid!, $templateId: uuid!) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        ended_at: { _is_null: false }
        _not: { adjustment: {} }
      }
      order_by: { started_at: desc }
      limit: 25
    ) {
      workout_template_id
      started_at
      workout_exercises(order_by: { sort_order: asc }) {
        exercise_id
        equipment
        tracking_mode
        exercise {
          id
          name
          equipment
        }
        sets(order_by: { set_index: asc }) {
          set_index
          set_type
          weight_kg
          reps
          duration_seconds
          distance_km
          rpe
        }
      }
    }
    workout_templates_by_pk(id: $templateId) {
      id
      workout_template_exercises(order_by: { sort_order: asc }) {
        equipment
        exercise {
          id
          equipment
        }
      }
    }
  }
`

export const FIND_MY_WORKOUT_BY_CLIENT_ID = `
  query FindMyWorkoutByClientId($userId: uuid!, $clientId: uuid!) {
    workouts(where: { user_id: { _eq: $userId }, client_id: { _eq: $clientId } }, limit: 1) {
      id
    }
  }
`

export const INSERT_WORKOUT = `
  mutation InsertWorkout($object: workouts_insert_input!) {
    insert_workouts_one(object: $object) {
      id
      title
      started_at
      workout_exercises {
        id
        equipment
        tracking_mode
        exercise {
          name
        }
        sets {
          id
          set_index
          weight_kg
          reps
        }
      }
    }
  }
`

export type CoachClient = {
  id: string
  coach_id: string
  athlete_id: string | null
  invited_email: string | null
  status: 'pending' | 'active' | 'archived'
  created_at: string
  archived_at?: string | null
  last_invited_at?: string | null
  invite_count?: number
  first_name?: string | null
  last_name?: string | null
  birth_date?: string | null
  phone?: string | null
  contact_email?: string | null
  /** P2-02 : code d'invitation à transmettre (autre adresse email). */
  invite_code?: string | null
  /** P2-02 : adresse du compte qui a saisi le code, à confirmer par le coach. */
  claimed_email?: string | null
  claimed_at?: string | null
  /** Opt-in athlète (lecture seule côté coach) : poids, tour de taille, mensurations. */
  share_body_metrics?: boolean
  /** Opt-in athlète (lecture seule côté coach) : journal alimentaire, objectifs. */
  share_nutrition?: boolean
  /** Dernière demande de partage envoyée par le coach (null = aucune en attente). */
  sharing_requested_at?: string | null
  athlete: { id: string; display_name: string } | null
}

export type ProgramDay = {
  id: string
  name: string
  sort_order: number
  program_exercises: Array<{
    id: string
    sort_order: number
    target_sets: number | null
    target_reps: string | null
    notes: string | null
    /** Équipement de la ligne (absent si le repli de schéma l'a retiré). */
    equipment?: string | null
    tracking_mode?: string | null
    exercise: Exercise
  }>
}

export type ProgramSession = {
  id: string
  week_index: number
  day_of_week: number
  workout_template_id: string
  sort_order: number
  template_snapshot: unknown
  time_local?: string | null
  workout_template?: { id: string; name: string } | null
}

export type Program = {
  id: string
  name: string
  description: string | null
  is_template: boolean
  created_at: string
  coach_id?: string | null
  athlete_id?: string | null
  duration_weeks?: number | null
  start_date?: string | null
  status?: string | null
  athlete?: { id: string; display_name: string } | null
  coach?: { id: string; display_name: string | null; avatar_url?: string | null } | null
  program_days: ProgramDay[]
  program_sessions?: ProgramSession[]
}

export type ClientWorkout = {
  id: string
  title: string
  started_at: string
  ended_at: string | null
  user: { id: string; display_name: string }
  workout_exercises: Array<{
    /** Équipement de la ligne (absent si le repli de schéma l'a retiré). */
    equipment?: string | null
    exercise: {
      name: string
      muscle_group: string | null
      secondary_muscle_groups?: string[] | null
      equipment?: string | null
    }
    sets: Array<{
      weight_kg: number | null
      reps: number | null
      set_type: string
    }>
  }>
}

export const LIST_MY_COACH_CLIENTS = `
  query ListMyCoachClients {
    coach_clients(order_by: { created_at: desc }) {
      id
      coach_id
      athlete_id
      invited_email
      status
      created_at
      archived_at
      last_invited_at
      invite_count
      first_name
      last_name
      birth_date
      phone
      contact_email
      invite_code
      claimed_email
      claimed_at
      share_body_metrics
      share_nutrition
      sharing_requested_at
      athlete {
        id
        display_name
      }
    }
  }
`

export const UPDATE_COACH_CLIENT_IDENTITY = `
  mutation UpdateCoachClientIdentity($id: uuid!, $set: coach_clients_set_input!) {
    update_coach_clients_by_pk(pk_columns: { id: $id }, _set: $set) {
      id
      first_name
      last_name
      birth_date
      phone
      contact_email
    }
  }
`

const COACH_CLIENT_CHARGE_FIELDS = `
  id
  coach_id
  coach_client_id
  label
  kind
  amount_cents
  currency
  due_date
  paid_at
  payment_method
  notes
  created_at
  updated_at
`

export const LIST_COACH_CLIENT_CHARGES = `
  query ListCoachClientCharges($coachClientId: uuid!) {
    coach_client_charges(
      where: { coach_client_id: { _eq: $coachClientId } }
      order_by: { due_date: desc }
    ) {
      ${COACH_CLIENT_CHARGE_FIELDS}
    }
  }
`

export const INSERT_COACH_CLIENT_CHARGE = `
  mutation InsertCoachClientCharge($object: coach_client_charges_insert_input!) {
    insert_coach_client_charges_one(object: $object) {
      ${COACH_CLIENT_CHARGE_FIELDS}
    }
  }
`

export const UPDATE_COACH_CLIENT_CHARGE = `
  mutation UpdateCoachClientCharge($id: uuid!, $set: coach_client_charges_set_input!) {
    update_coach_client_charges_by_pk(pk_columns: { id: $id }, _set: $set) {
      ${COACH_CLIENT_CHARGE_FIELDS}
    }
  }
`

export const DELETE_COACH_CLIENT_CHARGE = `
  mutation DeleteCoachClientCharge($id: uuid!) {
    delete_coach_client_charges_by_pk(id: $id) {
      id
    }
  }
`

export const DELETE_COACH_CLIENT = `
  mutation DeleteCoachClient($id: uuid!) {
    delete_coach_clients_by_pk(id: $id) {
      id
    }
  }
`

export const INSERT_COACH_CLIENT = `
  mutation InsertCoachClient($object: coach_clients_insert_input!) {
    insert_coach_clients_one(object: $object) {
      id
      invited_email
      status
      created_at
    }
  }
`

export const UPDATE_COACH_CLIENT_STATUS = `
  mutation UpdateCoachClientStatus($id: uuid!, $status: String!) {
    update_coach_clients_by_pk(
      pk_columns: { id: $id }
      _set: { status: $status }
    ) {
      id
      status
    }
  }
`

export const LIST_MY_PROGRAMS = `
  query ListMyPrograms {
    programs(order_by: { created_at: desc }) {
      id
      name
      description
      is_template
      coach_id
      athlete_id
      duration_weeks
      start_date
      status
      created_at
      athlete {
        id
        display_name
      }
      program_sessions(order_by: [{ week_index: asc }, { day_of_week: asc }]) {
        id
        week_index
        day_of_week
        workout_template_id
        sort_order
        time_local
      }
      program_days(order_by: { sort_order: asc }) {
        id
        name
        sort_order
        program_exercises(order_by: { sort_order: asc }) {
          id
          sort_order
          target_sets
          target_reps
          notes
          equipment
          tracking_mode
          exercise {
        id
        name
        name_fr
        muscle_group
        secondary_muscle_groups
            equipment
          }
        }
      }
    }
  }
`

export const GET_PROGRAM = `
  query GetProgram($id: uuid!) {
    programs_by_pk(id: $id) {
      id
      name
      description
      is_template
      athlete_id
      duration_weeks
      start_date
      status
      created_at
      athlete {
        id
        display_name
      }
      program_sessions(order_by: [{ week_index: asc }, { day_of_week: asc }, { sort_order: asc }]) {
        id
        week_index
        day_of_week
        workout_template_id
        sort_order
        template_snapshot
        time_local
        workout_template {
          id
          name
        }
      }
      program_days(order_by: { sort_order: asc }) {
        id
        name
        sort_order
        program_exercises(order_by: { sort_order: asc }) {
          id
          sort_order
          target_sets
          target_reps
          notes
          equipment
          tracking_mode
          exercise {
        id
        name
        name_fr
        muscle_group
        secondary_muscle_groups
            equipment
          }
        }
      }
    }
  }
`

export const INSERT_PROGRAM = `
  mutation InsertProgram($object: programs_insert_input!) {
    insert_programs_one(object: $object) {
      id
      name
      description
      is_template
    }
  }
`

export const UPDATE_PROGRAM = `
  mutation UpdateProgram($id: uuid!, $changes: programs_set_input!) {
    update_programs_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      name
      description
      is_template
    }
  }
`

export const INSERT_PROGRAM_DAY = `
  mutation InsertProgramDay($object: program_days_insert_input!) {
    insert_program_days_one(object: $object) {
      id
      name
      sort_order
    }
  }
`

export const INSERT_PROGRAM_EXERCISE = `
  mutation InsertProgramExercise($object: program_exercises_insert_input!) {
    insert_program_exercises_one(object: $object) {
      id
      sort_order
      target_sets
      target_reps
      exercise {
        id
        name
      }
    }
  }
`

export const DELETE_PROGRAM_EXERCISE = `
  mutation DeleteProgramExercise($id: uuid!) {
    delete_program_exercises_by_pk(id: $id) {
      id
    }
  }
`

export const LIST_ASSIGNED_COACH_PROGRAMS = `
  query ListAssignedCoachPrograms($athleteId: uuid!) {
    programs(
      where: {
        athlete_id: { _eq: $athleteId }
        is_template: { _eq: false }
        status: { _in: ["draft", "active", "completed"] }
      }
      order_by: { start_date: asc_nulls_last, created_at: desc }
    ) {
      id
      name
      duration_weeks
      start_date
      status
      coach_id
      coach {
        id
        display_name
        avatar_url
      }
      program_sessions(order_by: [{ week_index: asc }, { day_of_week: asc }]) {
        id
        week_index
        day_of_week
        workout_template_id
        sort_order
        template_snapshot
        time_local
        workout_template {
          id
          name
        }
      }
    }
  }
`

export const INSERT_PROGRAM_SESSION_ONE = `
  mutation InsertProgramSessionOne($object: program_sessions_insert_input!) {
    insert_program_sessions_one(object: $object) {
      id
      week_index
      day_of_week
      sort_order
      time_local
    }
  }
`

export const INSERT_PROGRAM_SESSIONS = `
  mutation InsertProgramSessions($objects: [program_sessions_insert_input!]!) {
    insert_program_sessions(objects: $objects) {
      returning {
        id
        week_index
        day_of_week
        time_local
      }
    }
  }
`

export const UPDATE_PROGRAM_SESSION = `
  mutation UpdateProgramSession($id: uuid!, $changes: program_sessions_set_input!) {
    update_program_sessions_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      week_index
      day_of_week
      time_local
      template_snapshot
    }
  }
`

export const DELETE_PROGRAM_SESSION = `
  mutation DeleteProgramSession($id: uuid!) {
    delete_program_sessions_by_pk(id: $id) {
      id
    }
  }
`

export const DELETE_PROGRAM_SESSIONS_BY_TEMPLATE = `
  mutation DeleteProgramSessionsByTemplate($templateId: uuid!) {
    delete_program_sessions(
      where: { workout_template_id: { _eq: $templateId } }
    ) {
      affected_rows
    }
  }
`

export const LIST_PROGRAM_WORKOUTS = `
  query ListProgramWorkouts($programId: uuid!) {
    workouts(
      where: { coach_program_id: { _eq: $programId } }
      order_by: { started_at: asc }
    ) {
      id
      program_session_id
      started_at
      workout_exercises {
        equipment
        exercise {
          muscle_group
          secondary_muscle_groups
          equipment
        }
        sets {
          weight_kg
          reps
          set_type
        }
      }
    }
  }
`

export const GET_COACH_PRESCRIPTION = `
  query GetCoachPrescription($id: uuid!) {
    coach_prescriptions_by_pk(id: $id) {
      id
      coach_id
      athlete_id
      workout_template_id
      program_day_id
      title
      starts_on
      duration_weeks
      created_at
      updated_at
      coach {
        id
        display_name
      }
      athlete {
        id
        display_name
      }
      coach_prescription_exercises(order_by: { sort_order: asc }) {
        id
        sort_order
        exercise_id
        template_exercise_id
        coach_comment
        illustration_file_id
        illustration_source
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          tracking_mode
          demo_file_id
          demo_poster_file_id
        }
        coach_prescription_sets(order_by: { set_index: asc }) {
          id
          set_index
          weight_kg
          reps
          rest_seconds
          set_type
          target_rpe
        }
      }
    }
  }
`

export const LIST_COACH_PRESCRIPTIONS_FOR_COACH = `
  query ListCoachPrescriptionsForCoach($limit: Int = 50) {
    coach_prescriptions(
      order_by: { updated_at: desc }
      limit: $limit
    ) {
      id
      title
      athlete_id
      updated_at
      athlete {
        id
        display_name
      }
    }
  }
`

export const LIST_MY_ASSIGNED_COACH_PRESCRIPTIONS = `
  query ListMyAssignedCoachPrescriptions($athleteId: uuid!, $limit: Int = 50) {
    coach_prescriptions(
      where: { athlete_id: { _eq: $athleteId } }
      order_by: { updated_at: desc }
      limit: $limit
    ) {
      id
      title
      updated_at
      coach {
        id
        display_name
      }
    }
  }
`

export const INSERT_COACH_PRESCRIPTION = `
  mutation InsertCoachPrescription($object: coach_prescriptions_insert_input!) {
    insert_coach_prescriptions_one(object: $object) {
      id
      title
    }
  }
`

export const UPDATE_COACH_PRESCRIPTION_META = `
  mutation UpdateCoachPrescriptionMeta($id: uuid!, $changes: coach_prescriptions_set_input!) {
    update_coach_prescriptions_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      title
      updated_at
    }
  }
`

export const UPDATE_COACH_PRESCRIPTION_EXERCISE = `
  mutation UpdateCoachPrescriptionExercise(
    $id: uuid!
    $changes: coach_prescription_exercises_set_input!
  ) {
    update_coach_prescription_exercises_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      coach_comment
      illustration_file_id
      illustration_source
    }
  }
`

/** Remplace toutes les séries d'un exercice prescrit, dans une seule transaction. */
export const REPLACE_COACH_PRESCRIPTION_SETS = `
  mutation ReplaceCoachPrescriptionSets(
    $exerciseLineId: uuid!
    $objects: [coach_prescription_sets_insert_input!]!
  ) {
    delete_coach_prescription_sets(where: { prescription_exercise_id: { _eq: $exerciseLineId } }) {
      affected_rows
    }
    insert_coach_prescription_sets(objects: $objects) {
      affected_rows
    }
  }
`

/** Dernières séries d'un athlète sur les exercices donnés, de la plus récente à la plus ancienne. */
export const LIST_ATHLETE_LAST_LOADS = `
  query ListAthleteLastLoads($athleteId: uuid!, $exerciseIds: [uuid!]!) {
    workout_exercises(
      where: { exercise_id: { _in: $exerciseIds }, workout: { user_id: { _eq: $athleteId } } }
      order_by: { workout: { started_at: desc } }
      limit: 200
    ) {
      id
      exercise_id
      equipment
      exercise {
        id
        equipment
      }
      workout {
        id
        started_at
      }
      sets(order_by: { set_index: asc }) {
        set_type
        weight_kg
        reps
        duration_seconds
      }
    }
  }
`

/**
 * P2-09 — dernière séance de chaque client actif (une ligne par athlète via
 * distinct_on), indépendante du volume des autres clients.
 */
export const LIST_CLIENTS_LAST_WORKOUT = `
  query ListClientsLastWorkout($athleteIds: [uuid!]!) {
    workouts(
      where: { user_id: { _in: $athleteIds } }
      distinct_on: user_id
      order_by: [{ user_id: asc }, { started_at: desc }]
    ) {
      id
      started_at
      user_id
    }
  }
`

export const LIST_CLIENT_WORKOUTS = `
  query ListClientWorkouts($limit: Int = 50) {
    workouts(
      where: {
        user: {
          coach_clients_as_athlete: { status: { _eq: active } }
        }
      }
      order_by: { started_at: desc }
      limit: $limit
    ) {
      id
      title
      started_at
      ended_at
      user {
        id
        display_name
      }
      workout_exercises {
        equipment
        exercise {
          name
          muscle_group
          secondary_muscle_groups
          equipment
        }
        sets {
          weight_kg
          reps
          set_type
        }
      }
    }
  }
`

const GET_WORKOUT_BY_ID_FIELDS = `
      id
      title
      started_at
      ended_at
      notes
      workout_template_id
      adjustment {
        level
      }
      workout_exercises(order_by: { sort_order: asc }) {
        id
        sort_order
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets(order_by: { set_index: asc }) {
          set_index
          weight_kg
          reps
          set_type
          duration_seconds
          distance_km
          rpe
        }
      }
`

export const GET_WORKOUT_BY_ID = `
  query GetWorkoutById($id: uuid!) {
    workouts_by_pk(id: $id) {
      share_token
${GET_WORKOUT_BY_ID_FIELDS}
    }
  }
`

export const GET_WORKOUT_BY_ID_WITHOUT_SHARE = `
  query GetWorkoutByIdWithoutShare($id: uuid!) {
    workouts_by_pk(id: $id) {
${GET_WORKOUT_BY_ID_FIELDS}
    }
  }
`

/** Séance partagée lue par son jeton uniquement (fonction SQL, audit sécurité H2). */
export const GET_SHARED_WORKOUT = `
  query GetSharedWorkout($token: uuid!) {
    get_shared_workout(args: { p_token: $token }) {
      value
    }
  }
`

/** Ancienne lecture directe (repli tant que `get_shared_workout` n'est pas déployée). */
export const GET_SHARED_WORKOUT_BY_TOKEN = `
  query GetSharedWorkoutByToken($token: uuid!) {
    workouts(where: { share_token: { _eq: $token } }, limit: 1) {
      id
      title
      started_at
      ended_at
      notes
      share_token
      user {
        display_name
      }
      workout_exercises(order_by: { sort_order: asc }) {
        id
        sort_order
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
        }
        sets(order_by: { set_index: asc }) {
          set_index
          weight_kg
          reps
          set_type
          duration_seconds
          distance_km
          rpe
        }
      }
    }
  }
`

/** Horodatages + FC lisibles par le rôle public (story data de la page partagée). */
export const GET_SHARED_WORKOUT_STORY_EXTRAS = `
  query GetSharedWorkoutStoryExtras($token: uuid!) {
    workouts(where: { share_token: { _eq: $token } }, limit: 1) {
      id
      workout_exercises {
        id
        sets {
          set_index
          completed_at
        }
      }
      heart_rate {
        per_minute
        zone_minutes
        avg_bpm
        max_bpm
        reference_max_bpm
      }
    }
  }
`

export const ENABLE_WORKOUT_SHARE = `
  mutation EnableWorkoutShare($id: uuid!, $shareToken: uuid!) {
    update_workouts_by_pk(
      pk_columns: { id: $id }
      _set: { share_token: $shareToken }
    ) {
      id
      share_token
    }
  }
`

export const GET_SHARED_TEMPLATE_BY_TOKEN = `
  query GetSharedTemplateByToken($token: uuid!) {
    workout_templates(where: { share_token: { _eq: $token } }, limit: 1) {
      id
      name
      default_rest_seconds
      share_token
      session_mode
      emom_interval_seconds
      emom_total_minutes
      user {
        display_name
      }
      workout_template_exercises(order_by: { sort_order: asc }) {
        id
        sort_order
        exercise_id
        superset_id
        default_rest_seconds
        target_reps
        target_weight_kg
        emom_group_id
        equipment
        tracking_mode
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
        }
        workout_template_sets(order_by: { set_index: asc }) {
          set_index
          weight_kg
          reps
          rest_seconds
          set_type
          duration_seconds
          target_rpe
        }
      }
    }
  }
`

export const ENABLE_TEMPLATE_SHARE = `
  mutation EnableTemplateShare($id: uuid!, $shareToken: uuid!) {
    update_workout_templates_by_pk(
      pk_columns: { id: $id }
      _set: { share_token: $shareToken }
    ) {
      id
      share_token
    }
  }
`

export const DELETE_WORKOUT = `
  mutation DeleteWorkout($id: uuid!) {
    delete_workouts_by_pk(id: $id) {
      id
    }
  }
`

export const GET_TEMPLATE_BY_SOURCE_WORKOUT = `
  query TemplateBySourceWorkout($workoutId: uuid!) {
    workout_templates(
      where: { source_workout_id: { _eq: $workoutId } }
      limit: 1
    ) {
      id
      name
    }
  }
`

export const LIST_MY_WORKOUT_TEMPLATES = `
  query ListMyWorkoutTemplates($scope: String!) {
    # user_id NULL = modèle système du catalogue (lisible via la permission catalogue) : à exclure.
    # scope : « personal » = séances perso de l'app, « coach » = bibliothèque de programmes.
    workout_templates(
      where: { user_id: { _is_null: false }, scope: { _eq: $scope } }
      order_by: { updated_at: desc }
    ) {
      id
      name
      folder_name
      created_at
      updated_at
      default_rest_seconds
      share_token
      session_mode
      emom_interval_seconds
      emom_total_minutes
      workout_template_exercises(order_by: { sort_order: asc }) {
        id
        sort_order
        exercise_id
        superset_id
        default_rest_seconds
        target_reps
        target_weight_kg
        emom_group_id
        equipment
        tracking_mode
        notes
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          tracking_mode
        }
        workout_template_sets(order_by: { set_index: asc }) {
          set_index
          weight_kg
          reps
          rest_seconds
          set_type
          duration_seconds
          target_rpe
          reps_max
          tempo
          target_percent_1rm
          is_amrap
          distance_m
        }
      }
    }
  }
`

/** Schéma sans `workout_templates.scope` (migration non appliquée) : tous les modèles perso. */
export const LIST_MY_WORKOUT_TEMPLATES_LEGACY = LIST_MY_WORKOUT_TEMPLATES.replace(
  'query ListMyWorkoutTemplates($scope: String!)',
  'query ListMyWorkoutTemplatesLegacy',
).replace(', scope: { _eq: $scope }', '')

export const SET_WORKOUT_TEMPLATE_SCOPE = `
  mutation SetWorkoutTemplateScope($id: uuid!, $scope: String!) {
    update_workout_templates_by_pk(pk_columns: { id: $id }, _set: { scope: $scope }) {
      id
      scope
    }
  }
`

export const LIST_COACH_PROGRAM_PROGRESS = `
  query ListCoachProgramProgress($programIds: [uuid!]!) {
    workouts(
      where: {
        coach_program_id: { _in: $programIds }
        program_session_id: { _is_null: false }
      }
    ) {
      id
      coach_program_id
      program_session_id
      started_at
    }
  }
`

export const GET_WORKOUT_TEMPLATE = `
  query GetWorkoutTemplate($id: uuid!) {
    workout_templates_by_pk(id: $id) {
      id
      name
      folder_name
      created_at
      updated_at
      default_rest_seconds
      share_token
      session_mode
      emom_interval_seconds
      emom_total_minutes
      workout_template_exercises(order_by: { sort_order: asc }) {
        id
        sort_order
        exercise_id
        superset_id
        default_rest_seconds
        target_reps
        target_weight_kg
        emom_group_id
        equipment
        tracking_mode
        notes
        exercise {
          id
          name
          name_fr
          muscle_group
          secondary_muscle_groups
          equipment
          tracking_mode
        }
        workout_template_sets(order_by: { set_index: asc }) {
          set_index
          weight_kg
          reps
          rest_seconds
          set_type
          duration_seconds
          target_rpe
          reps_max
          tempo
          target_percent_1rm
          is_amrap
          distance_m
        }
      }
    }
  }
`

export const INSERT_WORKOUT_TEMPLATE = `
  mutation InsertWorkoutTemplate($object: workout_templates_insert_input!) {
    insert_workout_templates_one(object: $object) {
      id
      name
      workout_template_exercises {
        id
        sort_order
        exercise {
          id
          name
        }
      }
    }
  }
`

export const UPDATE_WORKOUT_TEMPLATE = `
  mutation UpdateWorkoutTemplate(
    $id: uuid!
    $name: String!
    $defaultRestSeconds: Int!
    $folderName: String
    $sessionMode: String
    $emomIntervalSeconds: Int
    $emomTotalMinutes: Int
  ) {
    update_workout_templates_by_pk(
      pk_columns: { id: $id }
      _set: {
        name: $name
        folder_name: $folderName
        default_rest_seconds: $defaultRestSeconds
        session_mode: $sessionMode
        emom_interval_seconds: $emomIntervalSeconds
        emom_total_minutes: $emomTotalMinutes
        updated_at: "now()"
      }
    ) {
      id
      name
      folder_name
      default_rest_seconds
      session_mode
      emom_interval_seconds
      emom_total_minutes
      updated_at
    }
  }
`

export const UPDATE_WORKOUT_TEMPLATE_SOURCE = `
  mutation UpdateWorkoutTemplateSource($id: uuid!, $sourceWorkoutId: uuid!) {
    update_workout_templates_by_pk(
      pk_columns: { id: $id }
      _set: { source_workout_id: $sourceWorkoutId }
    ) {
      id
      source_workout_id
    }
  }
`

export const DELETE_WORKOUT_TEMPLATE_EXERCISES = `
  mutation DeleteWorkoutTemplateExercises($templateId: uuid!) {
    delete_workout_template_exercises(
      where: { template_id: { _eq: $templateId } }
    ) {
      affected_rows
    }
  }
`

export const INSERT_WORKOUT_TEMPLATE_EXERCISES = `
  mutation InsertWorkoutTemplateExercises(
    $objects: [workout_template_exercises_insert_input!]!
  ) {
    insert_workout_template_exercises(objects: $objects) {
      returning {
        id
        sort_order
      }
    }
  }
`

export const INSERT_WORKOUT_TEMPLATE_SETS = `
  mutation InsertWorkoutTemplateSets(
    $objects: [workout_template_sets_insert_input!]!
  ) {
    insert_workout_template_sets(objects: $objects) {
      affected_rows
    }
  }
`

export const DELETE_WORKOUT_TEMPLATE = `
  mutation DeleteWorkoutTemplate($id: uuid!) {
    delete_workout_templates_by_pk(id: $id) {
      id
    }
  }
`

export type ScheduledSessionRecord = {
  id: string
  title: string
  workout_template_id: string | null
  workout_template_id_b?: string | null
  recurrence_type: 'once' | 'weekly' | 'aba'
  weekdays: number[] | null
  scheduled_date: string | null
  /** Charges prévues par date ; absent avant migration. */
  planned_loads?: unknown
  time_local: string | null
  start_date: string
  end_date: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  workout_template?: { id: string; name: string } | null
  workout_template_b?: { id: string; name: string } | null
}

export type ScheduledSessionInput = {
  title: string
  workout_template_id?: string | null
  workout_template_id_b?: string | null
  recurrence_type: 'once' | 'weekly' | 'aba'
  weekdays?: number[] | null
  scheduled_date?: string | null
  time_local?: string | null
  start_date: string
  end_date?: string | null
  planned_loads?: PlannedLoadsByDate
  is_active?: boolean
}

export const LIST_MY_SCHEDULED_SESSIONS = `
  query ListMyScheduledSessions {
    scheduled_sessions(
      where: { is_active: { _eq: true } }
      order_by: { start_date: asc }
    ) {
      id
      title
      workout_template_id
      workout_template_id_b
      recurrence_type
      weekdays
      scheduled_date
      time_local
      start_date
      end_date
      is_active
      planned_loads
      created_at
      updated_at
      workout_template {
        id
        name
      }
      workout_template_b {
        id
        name
      }
    }
  }
`

export const LIST_ALL_MY_SCHEDULED_SESSIONS = `
  query ListAllMyScheduledSessions {
    scheduled_sessions(order_by: { updated_at: desc }) {
      id
      title
      workout_template_id
      workout_template_id_b
      recurrence_type
      weekdays
      scheduled_date
      time_local
      start_date
      end_date
      is_active
      planned_loads
      created_at
      updated_at
      workout_template {
        id
        name
      }
      workout_template_b {
        id
        name
      }
    }
  }
`

export const INSERT_SCHEDULED_SESSION = `
  mutation InsertScheduledSession($object: scheduled_sessions_insert_input!) {
    insert_scheduled_sessions_one(object: $object) {
      id
      title
      workout_template_id
      workout_template_id_b
      recurrence_type
      weekdays
      scheduled_date
      time_local
      start_date
      end_date
      is_active
      workout_template {
        id
        name
      }
      workout_template_b {
        id
        name
      }
    }
  }
`

export const UPDATE_SCHEDULED_SESSION = `
  mutation UpdateScheduledSession(
    $id: uuid!
    $changes: scheduled_sessions_set_input!
  ) {
    update_scheduled_sessions_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      title
      workout_template_id
      workout_template_id_b
      recurrence_type
      weekdays
      scheduled_date
      time_local
      start_date
      end_date
      is_active
      updated_at
      workout_template {
        id
        name
      }
      workout_template_b {
        id
        name
      }
    }
  }
`

/** Fusion atomique côté base : deux dates modifiées en parallèle ne s'écrasent pas. */
export const SET_SCHEDULED_SESSION_PLANNED_LOADS = `
  mutation SetScheduledSessionPlannedLoads($id: uuid!, $loads: jsonb!, $now: timestamptz!) {
    update_scheduled_sessions_by_pk(
      pk_columns: { id: $id }
      _append: { planned_loads: $loads }
      _set: { updated_at: $now }
    ) {
      id
    }
  }
`

export const CLEAR_SCHEDULED_SESSION_PLANNED_LOADS = `
  mutation ClearScheduledSessionPlannedLoads($id: uuid!, $date: String!, $now: timestamptz!) {
    update_scheduled_sessions_by_pk(
      pk_columns: { id: $id }
      _delete_key: { planned_loads: $date }
      _set: { updated_at: $now }
    ) {
      id
    }
  }
`

export const DELETE_SCHEDULED_SESSION = `
  mutation DeleteScheduledSession($id: uuid!) {
    delete_scheduled_sessions_by_pk(id: $id) {
      id
    }
  }
`

export type NutritionSettingsInput = {
  daily_calorie_target?: number
  carbs_pct?: number
  protein_pct?: number
  fat_pct?: number
  breakfast_pct?: number
  lunch_pct?: number
  snack_pct?: number
  dinner_pct?: number
  activity_level?: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active' | null
  calorie_adjustment?: number
  tdee_calculated?: number | null
  onboarded_at?: string | null
}

export const GET_NUTRITION_SETTINGS = `
  query GetNutritionSettings($userId: uuid!) {
    nutrition_settings_by_pk(user_id: $userId) {
      user_id
      daily_calorie_target
      carbs_pct
      protein_pct
      fat_pct
      breakfast_pct
      lunch_pct
      snack_pct
      dinner_pct
      activity_level
      calorie_adjustment
      tdee_calculated
      onboarded_at
      created_at
      updated_at
    }
  }
`

export const UPSERT_NUTRITION_SETTINGS = `
  mutation UpsertNutritionSettings($object: nutrition_settings_insert_input!) {
    insert_nutrition_settings_one(
      object: $object
      on_conflict: {
        constraint: nutrition_settings_pkey
        update_columns: [
          daily_calorie_target
          carbs_pct
          protein_pct
          fat_pct
          breakfast_pct
          lunch_pct
          snack_pct
          dinner_pct
          activity_level
          calorie_adjustment
          tdee_calculated
          onboarded_at
          updated_at
        ]
      }
    ) {
      user_id
      daily_calorie_target
      carbs_pct
      protein_pct
      fat_pct
      breakfast_pct
      lunch_pct
      snack_pct
      dinner_pct
      activity_level
      calorie_adjustment
      tdee_calculated
      onboarded_at
      created_at
      updated_at
    }
  }
`

export type UserMeasurementsInput = {
  sex?: 'male' | 'female' | null
  age?: number | null
  height_cm?: number | null
  waist_cm?: number | null
}

export const GET_USER_MEASUREMENTS = `
  query GetUserMeasurements($userId: uuid!) {
    user_measurements_by_pk(user_id: $userId) {
      user_id
      sex
      age
      height_cm
      waist_cm
      created_at
      updated_at
    }
  }
`

export const UPSERT_USER_MEASUREMENTS = `
  mutation UpsertUserMeasurements($object: user_measurements_insert_input!) {
    insert_user_measurements_one(
      object: $object
      on_conflict: {
        constraint: user_measurements_pkey
        update_columns: [sex, age, height_cm, waist_cm, updated_at]
      }
    ) {
      user_id
      sex
      age
      height_cm
      waist_cm
      created_at
      updated_at
    }
  }
`

export type WeightGoalInput = {
  target_weight_kg: number
  start_weight_kg: number
  goal_type: 'lose' | 'maintain' | 'gain'
  last_milestone_step?: number
  projected_completion_at?: string | null
  projection_computed_at?: string | null
  projection_weekly_rate_kg?: number | null
}

export const GET_WEIGHT_GOAL = `
  query GetWeightGoal($userId: uuid!) {
    weight_goals_by_pk(user_id: $userId) {
      user_id
      target_weight_kg
      start_weight_kg
      goal_type
      last_milestone_step
      projected_completion_at
      projection_computed_at
      projection_weekly_rate_kg
      created_at
      updated_at
    }
  }
`

export const UPSERT_WEIGHT_GOAL = `
  mutation UpsertWeightGoal($object: weight_goals_insert_input!) {
    insert_weight_goals_one(
      object: $object
      on_conflict: {
        constraint: weight_goals_pkey
        update_columns: [
          target_weight_kg
          start_weight_kg
          goal_type
          last_milestone_step
          updated_at
        ]
      }
    ) {
      user_id
      target_weight_kg
      start_weight_kg
      goal_type
      last_milestone_step
      created_at
      updated_at
    }
  }
`

export const UPDATE_WEIGHT_GOAL = `
  mutation UpdateWeightGoal(
    $userId: uuid!
    $changes: weight_goals_set_input!
  ) {
    update_weight_goals_by_pk(
      pk_columns: { user_id: $userId }
      _set: $changes
    ) {
      user_id
      target_weight_kg
      start_weight_kg
      goal_type
      last_milestone_step
      created_at
      updated_at
    }
  }
`

export const DELETE_WEIGHT_GOAL = `
  mutation DeleteWeightGoal($userId: uuid!) {
    delete_weight_goals_by_pk(user_id: $userId) {
      user_id
    }
  }
`

export type NutritionStreakValidatedDay = {
  user_id: string
  validated_date: string
  validated_at: string
}

export type NutritionStreakRecovery = {
  user_id: string
  frozen_streak: number
  progress: number
  started_on: string
  updated_at: string
}

export const LIST_NUTRITION_STREAK_VALIDATED_DAYS = `
  query ListNutritionStreakValidatedDays($from: date!, $userId: uuid!) {
    nutrition_streak_validated_days(
      where: {
        user_id: { _eq: $userId }
        validated_date: { _gte: $from }
      }
      order_by: { validated_date: desc }
    ) {
      user_id
      validated_date
      validated_at
    }
  }
`

export const INSERT_NUTRITION_STREAK_VALIDATED_DAY = `
  mutation InsertNutritionStreakValidatedDay(
    $object: nutrition_streak_validated_days_insert_input!
  ) {
    insert_nutrition_streak_validated_days_one(
      object: $object
      on_conflict: {
        constraint: nutrition_streak_validated_days_pkey
        update_columns: []
      }
    ) {
      user_id
      validated_date
      validated_at
    }
  }
`

export const GET_NUTRITION_STREAK_RECOVERY = `
  query GetNutritionStreakRecovery($userId: uuid!) {
    nutrition_streak_recovery_by_pk(user_id: $userId) {
      user_id
      frozen_streak
      progress
      started_on
      updated_at
    }
  }
`

export const UPSERT_NUTRITION_STREAK_RECOVERY = `
  mutation UpsertNutritionStreakRecovery(
    $object: nutrition_streak_recovery_insert_input!
  ) {
    insert_nutrition_streak_recovery_one(
      object: $object
      on_conflict: {
        constraint: nutrition_streak_recovery_pkey
        update_columns: [frozen_streak, progress, started_on, updated_at]
      }
    ) {
      user_id
      frozen_streak
      progress
      started_on
      updated_at
    }
  }
`

export const UPDATE_NUTRITION_STREAK_RECOVERY = `
  mutation UpdateNutritionStreakRecovery(
    $userId: uuid!
    $changes: nutrition_streak_recovery_set_input!
  ) {
    update_nutrition_streak_recovery_by_pk(
      pk_columns: { user_id: $userId }
      _set: $changes
    ) {
      user_id
      frozen_streak
      progress
      started_on
      updated_at
    }
  }
`

export const DELETE_NUTRITION_STREAK_RECOVERY = `
  mutation DeleteNutritionStreakRecovery($userId: uuid!) {
    delete_nutrition_streak_recovery_by_pk(user_id: $userId) {
      user_id
    }
  }
`

export type WeightEntry = {
  id: string
  user_id: string
  weight_kg: number
  logged_at: string
  source: string
}

export type WeightEntryInput = {
  weight_kg: number
  logged_at?: string
  source?: string
}

/** Séries candidates au niveau de force. `user_id` : un coach lit aussi les séances de ses clients. */
export const LIST_STRENGTH_LEVEL_SETS = `
  query StrengthLevelSets($userId: uuid!, $since: timestamptz!, $names: [String!]!) {
    workout_exercises(
      where: {
        workout: {
          user_id: { _eq: $userId }
          ended_at: { _is_null: false }
          started_at: { _gte: $since }
        }
        exercise: {
          _or: [
            { is_public: { _eq: true }, name: { _in: $names } }
            { forked_from: { is_public: { _eq: true }, name: { _in: $names } } }
          ]
        }
      }
    ) {
      id
      equipment
      workout {
        id
        started_at
      }
      exercise {
        id
        name
        equipment
        is_public
        forked_from {
          name
          is_public
        }
      }
      sets(where: { set_type: { _neq: "warmup" }, reps: { _gte: 1, _lte: 10 }, weight_kg: { _gt: 0 } }) {
        id
        weight_kg
        reps
        set_type
      }
    }
  }
`

export const LIST_WEIGHT_ENTRIES = `
  query ListWeightEntries($userId: uuid!) {
    weight_entries(
      where: { user_id: { _eq: $userId } }
      order_by: { logged_at: asc }
    ) {
      id
      user_id
      weight_kg
      logged_at
      source
    }
  }
`

export const INSERT_WEIGHT_ENTRY = `
  mutation InsertWeightEntry($object: weight_entries_insert_input!) {
    insert_weight_entries_one(object: $object) {
      id
      user_id
      weight_kg
      logged_at
      source
    }
  }
`

export type WaistEntry = {
  id: string
  user_id: string
  waist_cm: number
  logged_at: string
  source: string
}

export type WaistEntryInput = {
  waist_cm: number
  logged_at?: string
  source?: string
}

export const LIST_WAIST_ENTRIES = `
  query ListWaistEntries($userId: uuid!) {
    waist_entries(
      where: { user_id: { _eq: $userId } }
      order_by: { logged_at: asc }
    ) {
      id
      user_id
      waist_cm
      logged_at
      source
    }
  }
`

export const INSERT_WAIST_ENTRY = `
  mutation InsertWaistEntry($object: waist_entries_insert_input!) {
    insert_waist_entries_one(object: $object) {
      id
      user_id
      waist_cm
      logged_at
      source
    }
  }
`

export const LIST_MEAL_LOG_ENTRIES_FOR_RANGE = `
  query ListMealLogEntriesForRange($from: date!, $to: date!, $userId: uuid!) {
    meal_log_entries(
      where: {
        logged_date: { _gte: $from, _lte: $to }
        user_id: { _eq: $userId }
      }
      order_by: [{ logged_date: asc }, { created_at: asc }]
    ) {
      logged_date
      calories
    }
  }
`

export const LIST_MEAL_LOG_ENTRIES_FOR_HINTS = `
  query ListMealLogEntriesForHints($from: date!, $to: date!, $userId: uuid!) {
    meal_log_entries(
      where: {
        logged_date: { _gte: $from, _lte: $to }
        user_id: { _eq: $userId }
      }
      order_by: [{ logged_date: asc }, { created_at: asc }]
    ) {
      id
      user_id
      logged_date
      meal_type
      food_id
      custom_name
      quantity_g
      servings
      calories
      carbs_g
      protein_g
      fat_g
      food {
        serving_size_g
        salt_g
        sugar_g
        saturated_fat_g
      }
    }
  }
`

/** « Premiers pas » : au moins un aliment journalisé, tous jours confondus (1 id, rien d'autre). */
export const HAS_ANY_MEAL_LOG_ENTRY = `
  query HasAnyMealLogEntry($userId: uuid!) {
    meal_log_entries(where: { user_id: { _eq: $userId } }, limit: 1) {
      id
    }
  }
`

export const LIST_MEAL_LOG_ENTRIES_FOR_DATE = `
  query ListMealLogEntriesForDate($date: date!, $userId: uuid!) {
    meal_log_entries(
      where: { logged_date: { _eq: $date }, user_id: { _eq: $userId } }
      order_by: [{ meal_type: asc }, { created_at: asc }]
    ) {
      id
      user_id
      logged_date
      meal_type
      food_id
      custom_name
      quantity_g
      servings
      calories
      carbs_g
      protein_g
      fat_g
      created_at
      updated_at
      food {
        id
        user_id
        barcode
        name
        brand
        calories
        carbs_g
        protein_g
        fat_g
        salt_g
        sugar_g
        saturated_fat_g
        serving_size_g
        serving_label
        source
        off_product_id
        created_at
        updated_at
      }
    }
  }
`

export const INSERT_MEAL_LOG_ENTRY = `
  mutation InsertMealLogEntry($object: meal_log_entries_insert_input!) {
    insert_meal_log_entries_one(object: $object) {
      id
      logged_date
      meal_type
      food_id
      custom_name
      quantity_g
      servings
      calories
      carbs_g
      protein_g
      fat_g
      created_at
      updated_at
      food {
        id
        name
        brand
        calories
        carbs_g
        protein_g
        fat_g
        serving_size_g
        serving_label
        source
        off_product_id
      }
    }
  }
`

export const UPDATE_MEAL_LOG_ENTRY = `
  mutation UpdateMealLogEntry($id: uuid!, $changes: meal_log_entries_set_input!) {
    update_meal_log_entries_by_pk(pk_columns: { id: $id }, _set: $changes) {
      id
      logged_date
      meal_type
      food_id
      custom_name
      quantity_g
      servings
      calories
      carbs_g
      protein_g
      fat_g
      updated_at
      food {
        id
        name
        brand
        calories
        carbs_g
        protein_g
        fat_g
        serving_size_g
        serving_label
      }
    }
  }
`

export const DELETE_MEAL_LOG_ENTRY = `
  mutation DeleteMealLogEntry($id: uuid!) {
    delete_meal_log_entries_by_pk(id: $id) {
      id
    }
  }
`

export const FOOD_SEARCH_FIELDS = `
      id
      user_id
      barcode
      name
      brand
      calories
      carbs_g
      protein_g
      fat_g
      salt_g
      sugar_g
      saturated_fat_g
      serving_size_g
      serving_label
      source
      off_product_id
      ciqual_code
      created_at
      updated_at
`

/**
 * `$pattern` et sa variante `$patternAlt` (« oe » → « œ ») : la colonne `search_text`
 * ne replie pas les ligatures, « oeuf » et « œuf » doivent tous deux matcher.
 */
const FOOD_TEXT_MATCH = (variable: string, altVariable: string) =>
  `{ _or: [{ search_text: { _ilike: ${variable} } }, { search_text: { _ilike: ${altVariable} } }] }`

export const SEARCH_USER_FOODS = `
  query SearchUserFoods($userId: uuid!, $pattern: String!, $patternAlt: String!, $limit: Int = 10) {
    foods(
      where: {
        _and: [
          { user_id: { _eq: $userId } }
          ${FOOD_TEXT_MATCH('$pattern', '$patternAlt')}
        ]
      }
      order_by: [{ name: asc }]
      limit: $limit
    ) {
${FOOD_SEARCH_FIELDS}
    }
  }
`

/** Aliments `user` créés par les autres utilisateurs (+ orphelins `user_id` NULL). */
export const SEARCH_COMMUNITY_FOODS = `
  query SearchCommunityFoods(
    $userId: uuid!
    $pattern: String!
    $patternAlt: String!
    $limit: Int = 10
  ) {
    foods(
      where: {
        _and: [
          { source: { _eq: user } }
          { _or: [{ user_id: { _neq: $userId } }, { user_id: { _is_null: true } }] }
          ${FOOD_TEXT_MATCH('$pattern', '$patternAlt')}
        ]
      }
      order_by: [{ name: asc }]
      limit: $limit
    ) {
${FOOD_SEARCH_FIELDS}
    }
  }
`

/**
 * Candidats catalogue en une requête : noms qui commencent par la recherche
 * (`prefixMatches`) + noms qui la contiennent (`containsMatches`). Le tri alphabétique
 * Hasura coupe avant le classement : on récupère large puis on classe côté client.
 */
function buildCatalogCandidatesQuery(operationName: string, source: string) {
  return `
  query ${operationName}(
    $prefix: String!
    $prefixAlt: String!
    $pattern: String!
    $patternAlt: String!
    $limit: Int = 40
  ) {
    prefixMatches: foods(
      where: {
        _and: [{ source: { _eq: ${source} } }, ${FOOD_TEXT_MATCH('$prefix', '$prefixAlt')}]
      }
      order_by: [{ name: asc }]
      limit: $limit
    ) {
${FOOD_SEARCH_FIELDS}
    }
    containsMatches: foods(
      where: {
        _and: [{ source: { _eq: ${source} } }, ${FOOD_TEXT_MATCH('$pattern', '$patternAlt')}]
      }
      order_by: [{ name: asc }]
      limit: $limit
    ) {
${FOOD_SEARCH_FIELDS}
    }
  }
`
}

export const SEARCH_CIQUAL_FOODS = buildCatalogCandidatesQuery('SearchCiqualFoods', 'ciqual')

/**
 * Catalogue générique RCoach (source `rcoach`, migration 1766209100002). Requête séparée
 * et best effort côté client : tant que la migration n'est pas déployée, la valeur d'enum
 * est refusée par Postgres et seule cette couche est vide.
 */
export const SEARCH_RCOACH_FOODS = buildCatalogCandidatesQuery('SearchRcoachFoods', 'rcoach')

export const SEARCH_OFF_CATALOG_FOODS = buildCatalogCandidatesQuery(
  'SearchOffCatalogFoods',
  'open_food_facts',
)

export const INSERT_FOOD = `
  mutation InsertFood($object: foods_insert_input!) {
    insert_foods_one(object: $object) {
      id
      user_id
      barcode
      name
      brand
      calories
      carbs_g
      protein_g
      fat_g
      salt_g
      sugar_g
      saturated_fat_g
      serving_size_g
      serving_label
      source
      off_product_id
      created_at
      updated_at
    }
  }
`

export const GET_FOOD_BY_OFF_ID = `
  query GetFoodByOffId($offProductId: String!) {
    foods(where: { off_product_id: { _eq: $offProductId } }, limit: 1) {
      id
      user_id
      barcode
      name
      brand
      calories
      carbs_g
      protein_g
      fat_g
      salt_g
      sugar_g
      saturated_fat_g
      serving_size_g
      serving_label
      source
      off_product_id
      created_at
      updated_at
    }
  }
`

/** Code-barres : toutes les variantes EAN (avec / sans 0) en une requête. */
/**
 * Deux listes distinctes : les correspondances par `off_product_id` ne peuvent plus
 * évincer celles par `barcode` d'une fenêtre unique non triée (revue F9).
 */
export const GET_FOODS_BY_BARCODE_VARIANTS = `
  query GetFoodsByBarcodeVariants($variants: [String!]!) {
    by_barcode: foods(
      where: { barcode: { _in: $variants } }
      order_by: [{ barcode: asc }, { id: asc }]
      limit: 20
    ) {
${FOOD_SEARCH_FIELDS}
    }
    by_off_product_id: foods(
      where: { off_product_id: { _in: $variants } }
      order_by: [{ off_product_id: asc }, { id: asc }]
      limit: 20
    ) {
${FOOD_SEARCH_FIELDS}
    }
  }
`

export const LIST_FOOD_FAVORITES = `
  query ListFoodFavorites {
    food_favorites(order_by: { created_at: desc }) {
      id
      food_id
      created_at
      food {
        id
        name
        brand
        calories
        carbs_g
        protein_g
        fat_g
        serving_size_g
        serving_label
        source
        off_product_id
      }
    }
  }
`

export const INSERT_FOOD_FAVORITE = `
  mutation InsertFoodFavorite($foodId: uuid!) {
    insert_food_favorites_one(object: { food_id: $foodId }) {
      id
      food_id
      created_at
    }
  }
`

export const DELETE_FOOD_FAVORITE = `
  mutation DeleteFoodFavorite($id: uuid!) {
    delete_food_favorites_by_pk(id: $id) {
      id
    }
  }
`

export const LIST_FREQUENT_FOODS = `
  query ListFrequentFoods($since: date!, $userId: uuid!) {
    meal_log_entries(
      where: { logged_date: { _gte: $since }, user_id: { _eq: $userId } }
      order_by: { created_at: desc }
      limit: 200
    ) {
      food_id
      quantity_g
      servings
      food {
        id
        name
        brand
        calories
        carbs_g
        protein_g
        fat_g
        serving_size_g
        serving_label
        source
        off_product_id
      }
    }
  }
`

export const INSERT_FOOD_RENAME_PROPOSAL = `
  mutation InsertFoodRenameProposal($foodId: uuid!, $proposedName: String!) {
    insert_food_rename_proposals_one(
      object: { food_id: $foodId, proposed_name: $proposedName }
    ) {
      id
      food_id
      proposed_name
      status
      created_at
    }
  }
`

export const LIST_PENDING_FOOD_RENAME_PROPOSALS = `
  query ListPendingFoodRenameProposals {
    food_rename_proposals(
      where: { status: { _eq: pending } }
      order_by: { created_at: asc }
    ) {
      id
      proposed_name
      created_at
      food {
        id
        name
        brand
        source
      }
      proposer {
        id
        display_name
      }
    }
  }
`

export const REVIEW_FOOD_RENAME_PROPOSAL = `
  mutation ReviewFoodRenameProposal($id: uuid!, $status: food_rename_proposal_status!) {
    update_food_rename_proposals_by_pk(
      pk_columns: { id: $id }
      _set: { status: $status }
    ) {
      id
      status
      reviewed_at
      food {
        id
        name
      }
    }
  }
`

export const INSERT_FOOD_PORTION_TYPE = `
  mutation InsertFoodPortionType(
    $foodId: uuid!
    $portionName: String!
    $portionSizeG: numeric!
  ) {
    insert_food_portion_types_one(
      object: {
        food_id: $foodId
        portion_name: $portionName
        portion_size_g: $portionSizeG
      }
    ) {
      id
      food_id
      portion_name
      portion_size_g
      created_at
    }
  }
`

export const LIST_FOOD_PORTION_TYPES = `
  query ListFoodPortionTypes($foodId: uuid!) {
    food_portion_types(
      where: { food_id: { _eq: $foodId } }
      order_by: { created_at: desc }
    ) {
      id
      portion_name
      portion_size_g
      created_at
    }
  }
`

export const SEARCH_PROFILE_BY_FRIEND_CODE = `
  query SearchProfileByFriendCode($code: String!) {
    profiles(where: { friend_code: { _eq: $code } }, limit: 1) {
      id
      display_name
      avatar_url
      friend_code
    }
  }
`

/** Recherche d'un ami par code ami ou email exact (fonction SQL limitée, audit H1). */
export const FIND_FRIEND_PROFILE = `
  mutation FindFriendProfile($code: String, $email: String) {
    find_friend_profile(args: { p_code: $code, p_email: $email }) {
      value
    }
  }
`

export const SEARCH_PROFILE_BY_EMAIL = `
  query SearchProfileByEmail($email: String!) {
    profiles(where: { email: { _eq: $email } }, limit: 1) {
      id
      display_name
      avatar_url
      friend_code
    }
  }
`

export const LIST_MY_FRIENDSHIPS = `
  query ListMyFriendships {
    friendships(order_by: { created_at: desc }) {
      id
      requester_id
      addressee_id
      invited_email
      status
      created_at
      requester {
        id
        display_name
        avatar_url
        friend_code
        is_premium
      }
      addressee {
        id
        display_name
        avatar_url
        friend_code
        is_premium
      }
    }
  }
`

export const LIST_ACCEPTED_FRIENDS_ACTIVITY = `
  query ListAcceptedFriendsActivity($mealSince: date!, $workoutSince: timestamptz!) {
    friendships(
      where: { status: { _eq: accepted } }
      order_by: { created_at: asc }
    ) {
      id
      requester_id
      addressee_id
      status
      requester {
        id
        display_name
        avatar_url
        is_premium
        workouts(
          where: {
            ended_at: { _is_null: false }
            started_at: { _gte: $workoutSince }
          }
          order_by: { started_at: desc }
        ) {
          started_at
        }
        meal_log_entries(
          where: { logged_date: { _gte: $mealSince } }
          order_by: { logged_date: desc }
        ) {
          logged_date
          calories
        }
      }
      addressee {
        id
        display_name
        avatar_url
        is_premium
        workouts(
          where: {
            ended_at: { _is_null: false }
            started_at: { _gte: $workoutSince }
          }
          order_by: { started_at: desc }
        ) {
          started_at
        }
        meal_log_entries(
          where: { logged_date: { _gte: $mealSince } }
          order_by: { logged_date: desc }
        ) {
          logged_date
          calories
        }
      }
    }
  }
`

export const INSERT_FRIENDSHIP = `
  mutation InsertFriendship($object: friendships_insert_input!) {
    insert_friendships_one(object: $object) {
      id
      requester_id
      addressee_id
      invited_email
      status
      created_at
    }
  }
`

export const UPDATE_FRIENDSHIP_STATUS = `
  mutation UpdateFriendshipStatus($id: uuid!, $status: String!) {
    update_friendships_by_pk(
      pk_columns: { id: $id }
      _set: { status: $status }
    ) {
      id
      status
      addressee_id
    }
  }
`

export const DELETE_FRIENDSHIP = `
  mutation DeleteFriendship($id: uuid!) {
    delete_friendships_by_pk(id: $id) {
      id
    }
  }
`

export const INSERT_FRIEND_MOTIVATION = `
  mutation InsertFriendMotivation($object: friend_motivations_insert_input!) {
    insert_friend_motivations_one(object: $object) {
      id
      sender_id
      recipient_id
      emoji
      message
      preset_key
      created_at
    }
  }
`

export const COUNT_UNREAD_MOTIVATIONS = `
  query CountMotivationNotifications($userId: uuid!) {
    incoming: friend_motivations_aggregate(
      where: {
        recipient_id: { _eq: $userId }
        read_at: { _is_null: true }
      }
    ) {
      aggregate {
        count
      }
    }
    heartReplies: friend_motivations_aggregate(
      where: {
        sender_id: { _eq: $userId }
        hearted_at: { _is_null: false }
        sender_reply_seen_at: { _is_null: true }
      }
    ) {
      aggregate {
        count
      }
    }
  }
`

export const LIST_MY_SENT_MOTIVATIONS = `
  query ListMySentMotivations($userId: uuid!) {
    friend_motivations(
      where: { sender_id: { _eq: $userId } }
      order_by: { created_at: desc }
    ) {
      id
      sender_id
      recipient_id
      emoji
      message
      preset_key
      read_at
      hearted_at
      reply_message
      sender_reply_seen_at
      created_at
    }
  }
`

export const LIST_MY_SENT_MOTIVATIONS_LEGACY = `
  query ListMySentMotivationsLegacy($userId: uuid!) {
    friend_motivations(
      where: { sender_id: { _eq: $userId } }
      order_by: { created_at: desc }
    ) {
      id
      sender_id
      recipient_id
      emoji
      message
      preset_key
      read_at
      hearted_at
      reply_message
      created_at
    }
  }
`

export const LIST_UNSEEN_HEART_REPLIES = `
  query ListUnseenHeartReplies($userId: uuid!) {
    friend_motivations(
      where: {
        sender_id: { _eq: $userId }
        hearted_at: { _is_null: false }
        sender_reply_seen_at: { _is_null: true }
      }
      order_by: { hearted_at: desc }
    ) {
      id
      sender_id
      recipient_id
      emoji
      message
      preset_key
      read_at
      hearted_at
      reply_message
      sender_reply_seen_at
      created_at
      recipient {
        id
        display_name
        avatar_url
      }
    }
  }
`

export const LIST_UNREAD_MOTIVATIONS = `
  query ListUnreadMotivations($userId: uuid!) {
    friend_motivations(
      where: {
        recipient_id: { _eq: $userId }
        read_at: { _is_null: true }
      }
      order_by: { created_at: desc }
    ) {
      id
      sender_id
      recipient_id
      emoji
      message
      preset_key
      read_at
      hearted_at
      reply_message
      sender_reply_seen_at
      created_at
      sender {
        id
        display_name
        avatar_url
        is_premium
      }
    }
  }
`

export const LIST_UNREAD_MOTIVATIONS_LEGACY = `
  query ListUnreadMotivationsLegacy($userId: uuid!) {
    friend_motivations(
      where: {
        recipient_id: { _eq: $userId }
        read_at: { _is_null: true }
      }
      order_by: { created_at: desc }
    ) {
      id
      sender_id
      recipient_id
      emoji
      message
      preset_key
      read_at
      hearted_at
      reply_message
      sender_reply_seen_at
      created_at
    }
  }
`

export const MARK_MOTIVATION_REPLY_SEEN = `
  mutation MarkMotivationReplySeen($id: uuid!, $seenAt: timestamptz!) {
    update_friend_motivations_by_pk(
      pk_columns: { id: $id }
      _set: { sender_reply_seen_at: $seenAt }
    ) {
      id
      sender_reply_seen_at
    }
  }
`

export const MARK_MOTIVATION_READ = `
  mutation MarkMotivationRead($id: uuid!, $readAt: timestamptz!) {
    update_friend_motivations_by_pk(
      pk_columns: { id: $id }
      _set: { read_at: $readAt }
    ) {
      id
      read_at
    }
  }
`

export const REPLY_FRIEND_MOTIVATION = `
  mutation ReplyFriendMotivation(
    $id: uuid!
    $readAt: timestamptz!
    $heartedAt: timestamptz!
    $replyMessage: String
  ) {
    update_friend_motivations_by_pk(
      pk_columns: { id: $id }
      _set: {
        read_at: $readAt
        hearted_at: $heartedAt
        reply_message: $replyMessage
      }
    ) {
      id
      read_at
      hearted_at
      reply_message
    }
  }
`

export const START_MY_PREMIUM_TRIAL = `
  mutation StartMyPremiumTrial($billingPeriod: String!) {
    start_my_premium_trial(args: { p_billing_period: $billingPeriod }) {
      id
      user_id
      tier
      status
      billing_period
      current_period_end
      provider
      provider_ref
      trial_consumed_at
      created_at
      updated_at
    }
  }
`

export const CANCEL_MY_SUBSCRIPTION = `
  mutation CancelMySubscription {
    cancel_my_subscription {
      id
      user_id
      tier
      status
      billing_period
      current_period_end
      provider
      provider_ref
      trial_consumed_at
      created_at
      updated_at
    }
  }
`

export const RECONCILE_MY_SUBSCRIPTION = `
  mutation ReconcileMySubscription {
    reconcile_my_subscription {
      id
      user_id
      tier
      status
      billing_period
      current_period_end
      provider
      provider_ref
      trial_consumed_at
      created_at
      updated_at
    }
  }
`

export const GET_MY_SUBSCRIPTION = `
  query GetMySubscription($userId: uuid!) {
    subscriptions(where: { user_id: { _eq: $userId } }, limit: 1) {
      id
      user_id
      tier
      status
      billing_period
      current_period_end
      provider
      provider_ref
      trial_consumed_at
      created_at
      updated_at
    }
  }
`

export const GET_MY_COACH_SUBSCRIPTION = `
  query GetMyCoachSubscription($userId: uuid!) {
    coach_subscriptions_by_pk(user_id: $userId) {
      status
      billing_period
      current_period_end
    }
  }
`

export const INSERT_CANCELLATION_FEEDBACK = `
  mutation InsertCancellationFeedback($object: subscription_cancellation_feedback_insert_input!) {
    insert_subscription_cancellation_feedback_one(object: $object) {
      id
    }
  }
`

export const ADMIN_PLATFORM_METRICS = `
  query AdminPlatformMetrics($from: date!, $to: date!, $cohortWeeks: Int!) {
    admin_platform_metrics(
      args: { p_from: $from, p_to: $to, p_cohort_weeks: $cohortWeeks }
    ) {
      value
    }
  }
`

export const ADMIN_PLATFORM_RECENT_LISTS = `
  query AdminPlatformRecentLists($limit: Int!) {
    admin_platform_recent_lists(args: { p_limit: $limit }) {
      value
    }
  }
`

export const ADMIN_SUPPORT_REQUESTS = `
  query AdminSupportRequests($limit: Int!) {
    admin_support_requests(args: { p_limit: $limit }) {
      value
    }
  }
`

export const INSERT_SUPPORT_REQUEST = `
  mutation InsertSupportRequest($object: support_requests_insert_input!) {
    insert_support_requests_one(object: $object) {
      id
    }
  }
`

export const GET_FRIEND_PROFILE_SUMMARY = `
  query GetFriendProfileSummary(
    $friendId: uuid!
    $workoutLimit: Int!
    $workoutSince: timestamptz!
  ) {
    profiles_by_pk(id: $friendId) {
      id
      display_name
      avatar_url
      is_premium
      user_badges(order_by: { unlocked_at: desc }) {
        id
        user_id
        badge_key
        unlocked_at
      }
      workouts(
        where: {
          ended_at: { _is_null: false }
          started_at: { _gte: $workoutSince }
        }
        order_by: { started_at: desc }
        limit: $workoutLimit
      ) {
        id
        title
        started_at
        ended_at
        share_token
        workout_exercises(order_by: { sort_order: asc }) {
          id
          equipment
          tracking_mode
          exercise {
            id
            name
            name_fr
            muscle_group
            secondary_muscle_groups
            equipment
          }
          sets(order_by: { set_index: asc }) {
            set_index
            weight_kg
            reps
            set_type
            rpe
          }
        }
      }
    }
  }
`

export const GET_FRIEND_PROFILE = `
  query GetFriendProfile(
    $friendId: uuid!
    $workoutLimit: Int!
    $mealSince: date!
    $workoutSince: timestamptz!
  ) {
    profiles_by_pk(id: $friendId) {
      id
      display_name
      avatar_url
      is_premium
      user_badges(order_by: { unlocked_at: desc }) {
        id
        user_id
        badge_key
        unlocked_at
      }
      workouts(
        where: {
          ended_at: { _is_null: false }
          started_at: { _gte: $workoutSince }
        }
        order_by: { started_at: desc }
        limit: $workoutLimit
      ) {
        id
        title
        started_at
        ended_at
        share_token
        workout_exercises(order_by: { sort_order: asc }) {
          id
          equipment
          tracking_mode
          exercise {
            id
            name
            name_fr
            muscle_group
            secondary_muscle_groups
            equipment
          }
          sets(order_by: { set_index: asc }) {
            set_index
            weight_kg
            reps
            set_type
            rpe
          }
        }
      }
      meal_log_entries(
        where: { logged_date: { _gte: $mealSince } }
        order_by: { logged_date: desc }
      ) {
        logged_date
        calories
      }
    }
  }
`

export const LIST_MY_BADGES = `
  query ListMyBadges($userId: uuid!) {
    user_badges(
      where: { user_id: { _eq: $userId } }
      order_by: { unlocked_at: desc } 
    ) {
      id
      user_id
      badge_key
      unlocked_at
    }
  }
`

export const LIST_ACTIVE_BADGE_DEFINITIONS = `
  query ListActiveBadgeDefinitions {
    badge_definitions(
      where: { is_active: { _eq: true } }
      order_by: [{ sort_order: asc }, { key: asc }]
    ) {
      key
      label
      description
      category
      tier
      icon_name
      rule_type
      rule_threshold
      is_active
      sort_order
      unlock_count
      unlock_percent
      created_at
      updated_at
    }
  }
`

export const LIST_ALL_BADGE_DEFINITIONS = `
  query ListAllBadgeDefinitions {
    badge_definitions(order_by: [{ sort_order: asc }, { key: asc }]) {
      key
      label
      description
      category
      tier
      icon_name
      rule_type
      rule_threshold
      is_active
      sort_order
      unlock_count
      unlock_percent
      created_at
      updated_at
    }
  }
`

export const INSERT_BADGE_DEFINITION = `
  mutation InsertBadgeDefinition($object: badge_definitions_insert_input!) {
    insert_badge_definitions_one(object: $object) {
      key
      label
      description
      category
      tier
      icon_name
      rule_type
      rule_threshold
      is_active
      sort_order
      unlock_count
      unlock_percent
      created_at
      updated_at
    }
  }
`

export const UPDATE_BADGE_DEFINITION = `
  mutation UpdateBadgeDefinition(
    $key: String!
    $changes: badge_definitions_set_input!
  ) {
    update_badge_definitions_by_pk(pk_columns: { key: $key }, _set: $changes) {
      key
      label
      description
      category
      tier
      icon_name
      rule_type
      rule_threshold
      is_active
      sort_order
      unlock_count
      unlock_percent
      created_at
      updated_at
    }
  }
`

export const DELETE_BADGE_DEFINITION = `
  mutation DeleteBadgeDefinition($key: String!) {
    delete_badge_definitions_by_pk(key: $key) {
      key
    }
  }
`

export const INSERT_USER_BADGE = `
  mutation InsertUserBadge($badgeKey: String!) {
    insert_user_badges_one(
      object: { badge_key: $badgeKey }
      on_conflict: {
        constraint: user_badges_user_id_badge_key_key
        update_columns: []
      }
    ) {
      id
      user_id
      badge_key
      unlocked_at
    }
  }
`

export type AgentAccessTokenRow = {
  id: string
  label: string
  scopes: string[]
  token_prefix: string
  expires_at: string | null
  revoked_at: string | null
  last_used_at: string | null
  created_at: string
}

export const LIST_MY_AGENT_ACCESS_TOKENS = `
  query ListMyAgentAccessTokens($userId: uuid!) {
    agent_access_tokens(
      where: { user_id: { _eq: $userId }, revoked_at: { _is_null: true } }
      order_by: { created_at: desc }
    ) {
      id
      label
      scopes
      token_prefix
      expires_at
      revoked_at
      last_used_at
      created_at
    }
  }
`

export type CatalogSessionTemplate = {
  id: string
  slug: string
  title_fr: string
  description_fr: string | null
  level: string
  duration_minutes: number | null
  goal_tags: string[]
  sort_order: number
  source_workout_template_id: string
  source_workout_template?: {
    workout_template_exercises?: Array<{
      exercise?: { muscle_group?: string | null; secondary_muscle_groups?: string[] | null } | null
    }>
  } | null
}

export type CatalogSessionTemplateDetail = Omit<CatalogSessionTemplate, 'source_workout_template'> & {
  source_workout_template: WorkoutTemplate
}

export const LIST_PUBLISHED_CATALOG_SESSION_TEMPLATES = `
  query ListPublishedCatalogSessionTemplates {
    catalog_session_templates(
      where: { is_published: { _eq: true } }
      order_by: [{ sort_order: asc }, { title_fr: asc }]
    ) {
      id
      slug
      title_fr
      description_fr
      level
      duration_minutes
      goal_tags
      sort_order
      source_workout_template_id
      source_workout_template {
        workout_template_exercises(order_by: { sort_order: asc }) {
          exercise {
            name
            muscle_group
            secondary_muscle_groups
          }
        }
      }
    }
  }
`

export const GET_CATALOG_SESSION_TEMPLATE_BY_SLUG = `
  query GetCatalogSessionTemplateBySlug($slug: String!) {
    catalog_session_templates(
      where: { slug: { _eq: $slug }, is_published: { _eq: true } }
      limit: 1
    ) {
      id
      slug
      title_fr
      description_fr
      level
      duration_minutes
      goal_tags
      sort_order
      source_workout_template_id
      source_workout_template {
        id
        name
        default_rest_seconds
        session_mode
        emom_interval_seconds
        emom_total_minutes
        workout_template_exercises(order_by: { sort_order: asc }) {
          id
          sort_order
          exercise_id
          superset_id
          default_rest_seconds
          target_reps
          target_weight_kg
          emom_group_id
          equipment
          tracking_mode
          notes
          exercise {
            id
            name
            name_fr
            muscle_group
            secondary_muscle_groups
            equipment
          }
          workout_template_sets(order_by: { set_index: asc }) {
            set_index
            weight_kg
            reps
            rest_seconds
            set_type
            duration_seconds
            target_rpe
            reps_max
          }
        }
      }
    }
  }
`

export const IMPORT_CATALOG_SESSION_TEMPLATE = `
  mutation ImportCatalogSessionTemplate($slug: String!) {
    import_catalog_template(args: { p_slug: $slug }) {
      id
      name
      folder_name
      created_at
      updated_at
      default_rest_seconds
      session_mode
      emom_interval_seconds
      emom_total_minutes
    }
  }
`


/** Dashboard admin — toutes les entrées du catalogue (publiées ou non, rôle admin). */
export type AdminCatalogSessionTemplate = Omit<CatalogSessionTemplate, 'source_workout_template'> & {
  is_published: boolean
  updated_at: string
  source_workout_template: {
    id: string
    workout_template_exercises: Array<{
      exercise: { muscle_group?: string | null; secondary_muscle_groups?: string[] | null } | null
    }>
  } | null
}

export const LIST_ADMIN_CATALOG_SESSION_TEMPLATES = `
  query ListAdminCatalogSessionTemplates {
    catalog_session_templates(order_by: [{ sort_order: asc }, { title_fr: asc }]) {
      id
      slug
      title_fr
      description_fr
      level
      duration_minutes
      goal_tags
      sort_order
      is_published
      updated_at
      source_workout_template_id
      source_workout_template {
        id
        workout_template_exercises(order_by: { sort_order: asc }) {
          exercise {
            muscle_group
            secondary_muscle_groups
          }
        }
      }
    }
  }
`

/** Exercices d'un modèle perso avant publication (refus des exercices privés). */
export const GET_TEMPLATE_EXERCISE_VISIBILITY = `
  query GetTemplateExerciseVisibility($id: uuid!) {
    workout_templates_by_pk(id: $id) {
      id
      workout_template_exercises {
        exercise {
          name
          name_fr
          is_public
        }
      }
    }
  }
`

export const ADMIN_SAVE_CATALOG_TEMPLATE = `
  mutation AdminSaveCatalogTemplate(
    $slug: String!
    $titleFr: String!
    $descriptionFr: String
    $level: String!
    $durationMinutes: Int
    $goalTags: jsonb!
    $sortOrder: Int!
    $isPublished: Boolean!
    $sourceTemplateId: uuid
  ) {
    admin_save_catalog_template(
      args: {
        p_slug: $slug
        p_title_fr: $titleFr
        p_description_fr: $descriptionFr
        p_level: $level
        p_duration_minutes: $durationMinutes
        p_goal_tags: $goalTags
        p_sort_order: $sortOrder
        p_is_published: $isPublished
        p_source_template_id: $sourceTemplateId
      }
    ) {
      id
      slug
      title_fr
      is_published
    }
  }
`

export const ADMIN_DELETE_CATALOG_TEMPLATE = `
  mutation AdminDeleteCatalogTemplate($slug: String!) {
    admin_delete_catalog_template(args: { p_slug: $slug }) {
      id
      slug
    }
  }
`

/** Données du récap Bento : horodatage des séries + FC minute par minute (migration workout_recap_timeline). */
export const GET_WORKOUT_RECAP_EXTRAS = `
  query GetWorkoutRecapExtras($id: uuid!) {
    workouts_by_pk(id: $id) {
      id
      session_mode
      workout_exercises {
        id
        sets {
          set_index
          completed_at
        }
      }
      heart_rate {
        per_minute
        zone_minutes
        avg_bpm
        max_bpm
        reference_max_bpm
      }
    }
  }
`

/** FC des séances récentes (comparaison Effort sur 4 semaines). */
export const GET_RECENT_WORKOUT_HEART_RATES = `
  query GetRecentWorkoutHeartRates($since: timestamptz!, $before: timestamptz!) {
    workout_heart_rate(
      where: { workout: { started_at: { _gte: $since, _lt: $before } } }
      limit: 60
    ) {
      workout_id
      per_minute
      reference_max_bpm
      workout {
        started_at
      }
    }
  }
`

export type RecentWorkoutHeartRateRow = {
  workout_id: string
  per_minute: number[] | string | null
  /** FC max de référence au moment de la séance (P1-08), null pour l'historique ancien. */
  reference_max_bpm?: number | null
  workout: { started_at: string } | null
}

export type WorkoutRecapExtras = {
  id: string
  session_mode: string | null
  workout_exercises: Array<{
    id: string
    sets: Array<{ set_index: number; completed_at: string | null }>
  }>
  heart_rate: {
    per_minute: number[] | string
    zone_minutes: number[] | string
    avg_bpm: number | null
    max_bpm: number | null
    reference_max_bpm?: number | null
  } | null
}

export const UPSERT_WORKOUT_HEART_RATE = `
  mutation UpsertWorkoutHeartRate($object: workout_heart_rate_insert_input!) {
    insert_workout_heart_rate_one(
      object: $object
      on_conflict: {
        constraint: workout_heart_rate_pkey
        update_columns: [per_minute, zone_minutes, avg_bpm, max_bpm, reference_max_bpm]
      }
    ) {
      workout_id
    }
  }
`

/** Réglages FC max (profil). Requête séparée : tolérante si la migration n'est pas déployée. */
export type HeartRateSettings = {
  birth_year: number | null
  max_heart_rate_override: number | null
}

export const GET_MY_HEART_RATE_SETTINGS = `
  query GetMyHeartRateSettings($userId: uuid!) {
    profile_heart_rate_settings(where: { id: { _eq: $userId } }, limit: 1) {
      id
      birth_year
      max_heart_rate_override
    }
  }
`

export const UPDATE_MY_HEART_RATE_SETTINGS = `
  mutation UpdateMyHeartRateSettings($id: uuid!, $changes: profile_heart_rate_settings_set_input!) {
    update_profile_heart_rate_settings(where: { id: { _eq: $id } }, _set: $changes) {
      returning {
        id
        birth_year
        max_heart_rate_override
      }
    }
  }
`

/** Aliments du référentiel IA (`food-reference.ts`), chargés en une seule requête. */
export const GET_AI_REFERENCE_FOODS = `
  query GetAiReferenceFoods($ciqualCodes: [String!]!, $catalogSlugs: [String!]!) {
    foods(
      where: {
        _or: [
          { source: { _eq: ciqual }, ciqual_code: { _in: $ciqualCodes } }
          { source: { _eq: rcoach }, catalog_slug: { _in: $catalogSlugs } }
        ]
      }
    ) {
${FOOD_SEARCH_FIELDS}
      catalog_slug
    }
  }
`

/** Analyses IA consommées depuis `$since` (minuit Europe/Paris) pour une feature. */
export const GET_AI_USAGE_TODAY = `
  query GetAiUsageToday($feature: String!, $since: timestamptz!) {
    ai_usage_events_aggregate(
      where: { feature: { _eq: $feature }, created_at: { _gte: $since } }
    ) {
      aggregate {
        count
      }
    }
  }
`

// ---------------------------------------------------------------------------
// Coach : fiche client et pilotage
// ---------------------------------------------------------------------------

const COACH_INSIGHT_WORKOUT_FIELDS = `
      id
      title
      started_at
      ended_at
      program_session_id
      coach_prescription_id
      coach_prescription {
        id
        title
      }
      heart_rate {
        avg_bpm
        max_bpm
      }
      workout_exercises {
        equipment
        tracking_mode
        exercise {
          name
          muscle_group
          secondary_muscle_groups
          equipment
          is_public
          forked_from {
            name
            is_public
          }
        }
        sets {
          weight_kg
          reps
          set_type
          rpe
        }
      }
`

export const GET_COACH_CLIENT_INSIGHTS = `
  query GetCoachClientInsights(
    $athleteId: uuid!
    $workoutsSince: timestamptz!
    $mealsSince: date!
    $weightSince: timestamptz!
  ) {
    profiles_by_pk(id: $athleteId) {
      id
      display_name
    }
    workouts(
      where: { user_id: { _eq: $athleteId }, started_at: { _gte: $workoutsSince } }
      order_by: { started_at: desc }
    ) {
${COACH_INSIGHT_WORKOUT_FIELDS}
    }
    meal_log_entries(
      where: { user_id: { _eq: $athleteId }, logged_date: { _gte: $mealsSince } }
    ) {
      logged_date
      calories
      protein_g
      carbs_g
      fat_g
    }
    user_measurements_by_pk(user_id: $athleteId) {
      sex
      age
      height_cm
    }
    nutrition_settings_by_pk(user_id: $athleteId) {
      daily_calorie_target
      protein_pct
    }
    weight_entries(
      where: { user_id: { _eq: $athleteId }, logged_at: { _gte: $weightSince } }
      order_by: { logged_at: asc }
    ) {
      weight_kg
      logged_at
    }
    programs(
      where: { athlete_id: { _eq: $athleteId }, is_template: { _eq: false } }
      order_by: { start_date: desc }
    ) {
      id
      name
      start_date
      duration_weeks
      status
      is_template
      program_sessions(order_by: [{ week_index: asc }, { day_of_week: asc }, { sort_order: asc }]) {
        id
        week_index
        day_of_week
        template_snapshot
        time_local
      }
    }
  }
`

export const GET_COACH_PORTFOLIO = `
  query GetCoachPortfolio($athleteIds: [uuid!]!, $workoutsSince: timestamptz!, $mealsSince: date!) {
    workouts(
      where: { user_id: { _in: $athleteIds }, started_at: { _gte: $workoutsSince } }
      order_by: { started_at: desc }
    ) {
      user_id
${COACH_INSIGHT_WORKOUT_FIELDS}
    }
    meal_log_entries(
      where: { user_id: { _in: $athleteIds }, logged_date: { _gte: $mealsSince } }
      distinct_on: [user_id, logged_date]
      order_by: [{ user_id: asc }, { logged_date: asc }]
    ) {
      user_id
      logged_date
    }
    programs(where: { athlete_id: { _in: $athleteIds }, is_template: { _eq: false } }) {
      id
      name
      athlete_id
      start_date
      duration_weeks
      status
      is_template
      program_sessions {
        id
        week_index
        day_of_week
        template_snapshot
        time_local
      }
    }
  }
`

/**
 * SPEC-COACH-010 — page « Bilans de la semaine ». Une requête par lot de clients :
 * séances complètes de la semaine et de la précédente, historique allégé (records),
 * repas de la semaine, objectifs et pesées uniquement pour les clients qui partagent
 * (listes `nutritionIds` / `weightIds` ; les permissions Hasura filtrent de toute façon).
 * Les programmes viennent de `GET_COACH_PORTFOLIO`, déjà chargé pour la priorité.
 */
export const GET_COACH_WEEKLY_REVIEWS = `
  query GetCoachWeeklyReviews(
    $athleteIds: [uuid!]!
    $nutritionIds: [uuid!]!
    $weightIds: [uuid!]!
    $from: timestamptz!
    $until: timestamptz!
    $historyFrom: timestamptz!
    $weekStart: timestamptz!
    $mealsFrom: date!
    $mealsTo: date!
  ) {
    workouts(
      where: { user_id: { _in: $athleteIds }, started_at: { _gte: $from, _lt: $until } }
      order_by: { started_at: desc }
    ) {
      user_id
${COACH_INSIGHT_WORKOUT_FIELDS}
    }
    history: workouts(
      where: { user_id: { _in: $athleteIds }, started_at: { _gte: $historyFrom, _lt: $from } }
    ) {
      id
      user_id
      started_at
      program_session_id
      workout_exercises {
        exercise {
          name
        }
        sets {
          weight_kg
          reps
          set_type
        }
      }
    }
    meal_log_entries(
      where: { user_id: { _in: $nutritionIds }, logged_date: { _gte: $mealsFrom, _lte: $mealsTo } }
    ) {
      user_id
      logged_date
      calories
      protein_g
    }
    nutrition_settings(where: { user_id: { _in: $nutritionIds } }) {
      user_id
      daily_calorie_target
      protein_pct
    }
    weight_entries(
      where: { user_id: { _in: $weightIds }, logged_at: { _gte: $weekStart, _lt: $until } }
      order_by: { logged_at: asc }
    ) {
      user_id
      weight_kg
      logged_at
    }
    weight_before: weight_entries(
      where: { user_id: { _in: $weightIds }, logged_at: { _lt: $weekStart } }
      distinct_on: [user_id]
      order_by: [{ user_id: asc }, { logged_at: desc }]
    ) {
      user_id
      weight_kg
      logged_at
    }
  }
`

/**
 * SPEC-COACH-015 — rétention (page Statistiques). Une seule requête bornée
 * (clients actifs, 12 derniers mois, plafond `limit`) aux champs minimaux :
 * ni contenu des séances, ni nutrition, ni poids.
 */
export const GET_COACH_RETENTION = `
  query GetCoachRetention($athleteIds: [uuid!]!, $workoutsSince: timestamptz!, $limit: Int!) {
    workouts(
      where: { user_id: { _in: $athleteIds }, started_at: { _gte: $workoutsSince } }
      order_by: { started_at: desc }
      limit: $limit
    ) {
      user_id
      started_at
      program_session_id
    }
    programs(where: { athlete_id: { _in: $athleteIds }, is_template: { _eq: false } }) {
      id
      name
      athlete_id
      start_date
      duration_weeks
      status
      is_template
      program_sessions {
        id
        week_index
        day_of_week
      }
    }
  }
`

/** P1-12 — préférence email du coach (pas de ligne = activé). */
export const GET_COACH_NOTIFICATION_SETTINGS = `
  query CoachNotificationSettings($coachId: uuid!) {
    coach_notification_settings_by_pk(coach_id: $coachId) {
      coach_id
      email_enabled
    }
  }
`

export const UPSERT_COACH_NOTIFICATION_SETTINGS = `
  mutation UpsertCoachNotificationSettings($emailEnabled: Boolean!, $at: timestamptz!) {
    insert_coach_notification_settings_one(
      object: { email_enabled: $emailEnabled, updated_at: $at }
      on_conflict: {
        constraint: coach_notification_settings_pkey
        update_columns: [email_enabled, updated_at]
      }
    ) {
      coach_id
      email_enabled
    }
  }
`

/** Dernière séance réalisée de l'athlète sur un même modèle (préremplissage des charges). */
export const GET_LAST_WORKOUT_FOR_TEMPLATE = `
  query GetLastWorkoutForTemplate($userId: uuid!, $templateId: uuid!) {
    workouts(
      where: {
        user_id: { _eq: $userId }
        workout_template_id: { _eq: $templateId }
        ended_at: { _is_null: false }
        _not: { adjustment: {} }
      }
      order_by: { started_at: desc }
      limit: 1
    ) {
      id
      workout_exercises(order_by: { sort_order: asc }) {
        exercise_id
        sets(order_by: { set_index: asc }) {
          set_index
          set_type
          weight_kg
        }
      }
    }
  }
`

/** Séances coach réalisées avec leur prescription (vue coach prévu / fait). */
export const LIST_PRESCRIBED_WORKOUT_OUTCOMES = `
  query ListPrescribedWorkoutOutcomes($where: workouts_bool_exp!, $limit: Int = 12) {
    workouts(
      where: { _and: [$where, { program_session_id: { _is_null: false } }, { ended_at: { _is_null: false } }] }
      order_by: { started_at: desc }
      limit: $limit
    ) {
      id
      title
      started_at
      program_session_id
      program_session {
        id
        week_index
        template_snapshot
      }
      workout_exercises(order_by: { sort_order: asc }) {
        exercise_id
        prescribed_exercise_id
        deviation_reason
        skipped
        exercise {
          name
        }
        sets(order_by: { set_index: asc }) {
          weight_kg
          reps
          set_type
        }
      }
    }
  }
`

/** Onboarding coach — profil pro (1–1 avec profiles). */
const COACH_PROFILE_FIELDS = `
  user_id
  display_name_pro
  business_name
  specialties
  specialty_other
  coach_type
  delivery_modes
  monthly_clients_range
  current_tools
  acquisition_channel
  acquisition_other
  onboarding_completed_at
  onboarding_skipped_steps
  updated_at
`

export const GET_MY_COACH_PROFILE = `
  query MyCoachProfile($userId: uuid!) {
    coach_profiles_by_pk(user_id: $userId) {
      ${COACH_PROFILE_FIELDS}
    }
  }
`

export const UPSERT_COACH_PROFILE = `
  mutation UpsertCoachProfile($object: coach_profiles_insert_input!) {
    insert_coach_profiles_one(
      object: $object
      on_conflict: {
        constraint: coach_profiles_pkey
        update_columns: [
          display_name_pro
          business_name
          specialties
          specialty_other
          coach_type
          delivery_modes
          monthly_clients_range
          current_tools
          acquisition_channel
          acquisition_other
          onboarding_skipped_steps
        ]
      }
    ) {
      ${COACH_PROFILE_FIELDS}
    }
  }
`

export const COMPLETE_COACH_ONBOARDING = `
  mutation CompleteCoachOnboarding($userId: uuid!, $at: timestamptz!) {
    update_coach_profiles_by_pk(
      pk_columns: { user_id: $userId }
      _set: { onboarding_completed_at: $at }
    ) {
      ${COACH_PROFILE_FIELDS}
    }
  }
`

/* ------------------------------------------------------------------------- */
/* Catalogue v2 : catégories, collections (bannières), visuels, favoris.      */
/* ------------------------------------------------------------------------- */

export type CatalogCategoryRow = {
  slug: string
  title_fr: string
  subtitle_fr: string | null
  emoji: string | null
  color: string
  banner_file_id: string | null
  is_published: boolean
  sort_order: number
}

export type CatalogCollectionRow = {
  slug: string
  title_fr: string
  subtitle_fr: string | null
  kicker_fr: string | null
  cta_label_fr: string | null
  color: string
  banner_file_id: string | null
  starts_at: string | null
  ends_at: string | null
  is_published: boolean
  sort_order: number
  items: Array<{ template_slug: string; sort_order: number }>
}

/** Colonnes v2 d'une entrée du catalogue (migration catalog_categories_collections). */
export type CatalogSessionTemplateV2Fields = {
  category_slug: string | null
  tagline_fr: string | null
  equipment: string[]
  focus_area: string | null
  cover_file_id: string | null
  is_featured: boolean
  published_at: string | null
  /** Séance réservée aux abonnés Premium (contenu masqué côté Hasura sinon). */
  is_premium: boolean
}

export type CatalogSessionTemplateV2 = Omit<CatalogSessionTemplate, 'source_workout_template'> &
  CatalogSessionTemplateV2Fields & {
    source_workout_template?: {
      workout_template_exercises?: Array<{
        exercise?: {
          muscle_group?: string | null
          name?: string | null
          name_fr?: string | null
        } | null
      }>
    } | null
  }

const CATALOG_CATEGORY_FIELDS = `
  slug
  title_fr
  subtitle_fr
  emoji
  color
  banner_file_id
  is_published
  sort_order
`

const CATALOG_COLLECTION_FIELDS = `
  slug
  title_fr
  subtitle_fr
  kicker_fr
  cta_label_fr
  color
  banner_file_id
  starts_at
  ends_at
  is_published
  sort_order
  items(order_by: { sort_order: asc }) {
    template_slug
    sort_order
  }
`

/** Accueil du catalogue athlète : une seule requête (catégories + collections + séances). */
export const LIST_CATALOG_BROWSE = `
  query ListCatalogBrowse {
    catalog_categories(
      where: { is_published: { _eq: true } }
      order_by: [{ sort_order: asc }, { title_fr: asc }]
    ) {
      ${CATALOG_CATEGORY_FIELDS}
    }
    catalog_collections(
      where: { is_published: { _eq: true } }
      order_by: [{ sort_order: asc }, { title_fr: asc }]
    ) {
      ${CATALOG_COLLECTION_FIELDS}
    }
    catalog_session_templates(
      where: { is_published: { _eq: true } }
      order_by: [{ sort_order: asc }, { title_fr: asc }]
    ) {
      id
      slug
      title_fr
      description_fr
      level
      duration_minutes
      goal_tags
      sort_order
      source_workout_template_id
      category_slug
      tagline_fr
      equipment
      focus_area
      cover_file_id
      is_featured
      published_at
      is_premium
      source_workout_template {
        workout_template_exercises(order_by: { sort_order: asc }) {
          equipment
          exercise {
            muscle_group
            name
            name_fr
          }
        }
      }
    }
  }
`

export const LIST_MY_CATALOG_FAVORITES = `
  query ListMyCatalogFavorites {
    catalog_favorites(order_by: { created_at: desc }) {
      template_slug
    }
  }
`

export const ADD_CATALOG_FAVORITE = `
  mutation AddCatalogFavorite($slug: String!) {
    insert_catalog_favorites_one(
      object: { template_slug: $slug }
      on_conflict: { constraint: catalog_favorites_pkey, update_columns: [] }
    ) {
      template_slug
    }
  }
`

export const REMOVE_CATALOG_FAVORITE = `
  mutation RemoveCatalogFavorite($slug: String!) {
    delete_catalog_favorites(where: { template_slug: { _eq: $slug } }) {
      affected_rows
    }
  }
`

/* Admin */

export const LIST_ADMIN_CATALOG_TAXONOMY = `
  query ListAdminCatalogTaxonomy {
    catalog_categories(order_by: [{ sort_order: asc }, { title_fr: asc }]) {
      ${CATALOG_CATEGORY_FIELDS}
    }
    catalog_collections(order_by: [{ sort_order: asc }, { title_fr: asc }]) {
      ${CATALOG_COLLECTION_FIELDS}
    }
  }
`

export const LIST_ADMIN_CATALOG_TEMPLATE_PRESENTATION = `
  query ListAdminCatalogTemplatePresentation {
    catalog_session_templates {
      slug
      category_slug
      tagline_fr
      equipment
      focus_area
      cover_file_id
      is_featured
      published_at
      is_premium
    }
  }
`

export const ADMIN_UPSERT_CATALOG_CATEGORY = `
  mutation AdminUpsertCatalogCategory($object: catalog_categories_insert_input!) {
    insert_catalog_categories_one(
      object: $object
      on_conflict: {
        constraint: catalog_categories_pkey
        update_columns: [title_fr, subtitle_fr, emoji, color, banner_file_id, is_published, sort_order]
      }
    ) {
      slug
      title_fr
    }
  }
`

export const ADMIN_DELETE_CATALOG_CATEGORY = `
  mutation AdminDeleteCatalogCategory($slug: String!) {
    delete_catalog_categories_by_pk(slug: $slug) {
      slug
    }
  }
`

export const ADMIN_UPSERT_CATALOG_COLLECTION = `
  mutation AdminUpsertCatalogCollection(
    $object: catalog_collections_insert_input!
    $slug: String!
    $items: [catalog_collection_items_insert_input!]!
  ) {
    insert_catalog_collections_one(
      object: $object
      on_conflict: {
        constraint: catalog_collections_pkey
        update_columns: [
          title_fr
          subtitle_fr
          kicker_fr
          cta_label_fr
          color
          banner_file_id
          starts_at
          ends_at
          is_published
          sort_order
        ]
      }
    ) {
      slug
      title_fr
    }
    delete_catalog_collection_items(where: { collection_slug: { _eq: $slug } }) {
      affected_rows
    }
    insert_catalog_collection_items(objects: $items) {
      affected_rows
    }
  }
`

export const ADMIN_DELETE_CATALOG_COLLECTION = `
  mutation AdminDeleteCatalogCollection($slug: String!) {
    delete_catalog_collections_by_pk(slug: $slug) {
      slug
    }
  }
`

export const ADMIN_UPDATE_CATALOG_TEMPLATE_PRESENTATION = `
  mutation AdminUpdateCatalogTemplatePresentation(
    $slug: String!
    $set: catalog_session_templates_set_input!
  ) {
    update_catalog_session_templates(where: { slug: { _eq: $slug } }, _set: $set) {
      affected_rows
    }
  }
`

const EXERCISE_FORK_FIELDS_FRAGMENT = `
      id
      name
      name_fr
      muscle_group
      secondary_muscle_groups
      equipment
      equipment_options
      is_public
      tracking_mode
      description_fr
      demo_poster_file_id
      created_by
      forked_from_id
      fork_status
`

export const UPDATE_EXERCISE = `
  mutation UpdateExercise($id: uuid!, $set: exercises_set_input!) {
    update_exercises_by_pk(pk_columns: { id: $id }, _set: $set) {
${EXERCISE_FORK_FIELDS_FRAGMENT}
    }
  }
`

export const INSERT_EXERCISE_FORK = `
  mutation InsertExerciseFork($object: exercises_insert_input!) {
    insert_exercises_one(object: $object) {
${EXERCISE_FORK_FIELDS_FRAGMENT}
    }
  }
`

export const LIST_PENDING_EXERCISE_FORKS = `
  query ListPendingExerciseForks {
    exercises(
      where: { fork_status: { _eq: "pending" } }
      order_by: { created_at: desc }
    ) {
${EXERCISE_FORK_FIELDS_FRAGMENT}
      created_at
      creator {
        id
        display_name
      }
      forked_from {
        id
        name
        name_fr
        muscle_group
        secondary_muscle_groups
        equipment
        tracking_mode
        description_fr
        demo_poster_file_id
      }
    }
  }
`

export const ADMIN_APPROVE_EXERCISE_FORK = `
  mutation AdminApproveExerciseFork($forkId: uuid!) {
    admin_approve_exercise_fork(args: { p_fork_id: $forkId }) {
      id
      name
      name_fr
    }
  }
`

export const ADMIN_REJECT_EXERCISE_FORK = `
  mutation AdminRejectExerciseFork($forkId: uuid!) {
    admin_reject_exercise_fork(args: { p_fork_id: $forkId }) {
      id
      fork_status
    }
  }
`

export const LIST_EXERCISE_CATALOG_CHANGES = `
  query ListExerciseCatalogChanges($limit: Int!) {
    exercise_catalog_changes(order_by: { created_at: desc }, limit: $limit) {
      id
      exercise_id
      before
      after
      created_at
      proposer {
        id
        display_name
      }
    }
  }
`

// ---- Fil Social (publications manuelles de séances) ----

export type FeedPost = {
  id: string
  user_id: string
  workout_id: string
  format: 'photo' | 'gauges'
  caption: string
  photo_file_id: string | null
  snapshot: unknown
  created_at: string
  author?: {
    id: string
    display_name: string
    avatar_url: string | null
    is_premium?: boolean
    role?: ProfileRole
  } | null
}

const FEED_POST_FIELDS = `
  id
  user_id
  workout_id
  format
  caption
  photo_file_id
  snapshot
  created_at
  author {
    id
    display_name
    avatar_url
    is_premium
    role
  }
`

export const LIST_FEED_POSTS = `
  query ListFeedPosts($limit: Int!) {
    feed_posts(order_by: { created_at: desc }, limit: $limit) {
      ${FEED_POST_FIELDS}
    }
  }
`

export const GET_MY_FEED_POST_FOR_WORKOUT = `
  query GetMyFeedPostForWorkout($workoutId: uuid!) {
    feed_posts(where: { workout_id: { _eq: $workoutId } }, limit: 1) {
      id
    }
  }
`

export const INSERT_FEED_POST = `
  mutation InsertFeedPost($object: feed_posts_insert_input!) {
    insert_feed_posts_one(object: $object) {
      id
    }
  }
`

export const DELETE_FEED_POST = `
  mutation DeleteFeedPost($id: uuid!) {
    delete_feed_posts_by_pk(id: $id) {
      id
      photo_file_id
    }
  }
`

// ---- Fil Social : messages du coach à ses athlètes ----

export type CoachPost = {
  id: string
  coach_id: string
  body: string
  created_at: string
  coach?: {
    id: string
    display_name: string
    avatar_url: string | null
    is_premium?: boolean
  } | null
}

export const LIST_COACH_POSTS = `
  query ListCoachPosts($limit: Int!) {
    coach_posts(order_by: { created_at: desc }, limit: $limit) {
      id
      coach_id
      body
      created_at
      coach {
        id
        display_name
        avatar_url
        is_premium
      }
    }
  }
`

export const INSERT_COACH_POST = `
  mutation InsertCoachPost($body: String!) {
    insert_coach_posts_one(object: { body: $body }) {
      id
    }
  }
`

export const DELETE_COACH_POST = `
  mutation DeleteCoachPost($id: uuid!) {
    delete_coach_posts_by_pk(id: $id) {
      id
    }
  }
`

/*
 * Export RGPD en libre-service (SPEC-RGPD-004, art. 15 et 20).
 * Chaque requête filtre explicitement sur l'appelant (`$userId`) : les permissions
 * Hasura laissent aussi lire les données d'athlètes (coach) ou d'amis, qui ne
 * doivent pas se retrouver dans l'archive. Les listes sont paginées (limit/offset).
 */
export const EXPORT_MY_SINGLETONS = `
  query ExportMySingletons($userId: uuid!) {
    user_measurements(where: { user_id: { _eq: $userId } }, limit: 1) {
      sex
      age
      height_cm
      waist_cm
      created_at
      updated_at
    }
    weight_goals(where: { user_id: { _eq: $userId } }, limit: 1) {
      target_weight_kg
      start_weight_kg
      goal_type
      projected_completion_at
      projection_weekly_rate_kg
      created_at
      updated_at
    }
    nutrition_settings(where: { user_id: { _eq: $userId } }, limit: 1) {
      daily_calorie_target
      carbs_pct
      protein_pct
      fat_pct
      breakfast_pct
      lunch_pct
      snack_pct
      dinner_pct
      activity_level
      calorie_adjustment
      tdee_calculated
      onboarded_at
      created_at
      updated_at
    }
  }
`

export const EXPORT_MY_WEIGHT_ENTRIES = `
  query ExportMyWeightEntries($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: weight_entries(
      where: { user_id: { _eq: $userId } }
      order_by: [{ logged_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      weight_kg
      logged_at
      source
    }
  }
`

export const EXPORT_MY_ACTIVITIES = `
  query ExportMyActivities($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: workout_activities(
      where: { user_id: { _eq: $userId } }
      order_by: [{ created_at: asc }, { workout_id: asc }]
      limit: $limit
      offset: $offset
    ) {
      workout_id
      sport_key
      sport_label
      format
      entry
      moving_seconds
      distance_m
      details
      created_at
    }
  }
`

export const EXPORT_MY_WAIST_ENTRIES = `
  query ExportMyWaistEntries($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: waist_entries(
      where: { user_id: { _eq: $userId } }
      order_by: [{ logged_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      waist_cm
      logged_at
      source
    }
  }
`

/** « Tout effacer » : retire les mentions « séance allégée », jamais les séances. */
export const DELETE_MY_WORKOUT_ADJUSTMENTS = `
  mutation DeleteMyWorkoutAdjustments($userId: uuid!) {
    delete_workout_adjustments(where: { user_id: { _eq: $userId } }) {
      affected_rows
    }
  }
`

export const EXPORT_MY_WORKOUTS = `
  query ExportMyWorkouts($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: workouts(
      where: { user_id: { _eq: $userId } }
      order_by: [{ started_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      title
      started_at
      ended_at
      notes
      session_mode
      created_at
      adjustment {
        level
      }
      heart_rate {
        avg_bpm
        max_bpm
        reference_max_bpm
        zone_minutes
        per_minute
      }
      workout_exercises(order_by: { sort_order: asc }) {
        sort_order
        superset_id
        notes
        exercise {
          name
          name_fr
        }
        sets(order_by: { set_index: asc }) {
          set_index
          set_type
          weight_kg
          reps
          distance_km
          duration_seconds
          rpe
          completed_at
        }
      }
    }
  }
`

export const EXPORT_MY_MEAL_LOG = `
  query ExportMyMealLog($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: meal_log_entries(
      where: { user_id: { _eq: $userId } }
      order_by: [{ logged_date: asc }, { created_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      logged_date
      meal_type
      custom_name
      quantity_g
      servings
      calories
      carbs_g
      protein_g
      fat_g
      created_at
      food {
        name
        brand
      }
    }
  }
`

export const EXPORT_MY_FOODS = `
  query ExportMyFoods($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: foods(
      where: { user_id: { _eq: $userId } }
      order_by: [{ created_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      name
      brand
      barcode
      calories
      carbs_g
      protein_g
      fat_g
      sugar_g
      saturated_fat_g
      salt_g
      serving_size_g
      serving_label
      created_at
      updated_at
    }
  }
`

export const EXPORT_MY_FOOD_FAVORITES = `
  query ExportMyFoodFavorites($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: food_favorites(
      where: { user_id: { _eq: $userId } }
      order_by: [{ created_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      food_id
      created_at
    }
  }
`

export const EXPORT_MY_WORKOUT_TEMPLATES = `
  query ExportMyWorkoutTemplates($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: workout_templates(
      where: { user_id: { _eq: $userId } }
      order_by: [{ created_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      name
      folder_name
      session_mode
      default_rest_seconds
      created_at
      updated_at
      workout_template_exercises(order_by: { sort_order: asc }) {
        sort_order
        superset_id
        notes
        default_rest_seconds
        exercise {
          name
          name_fr
        }
        workout_template_sets(order_by: { set_index: asc }) {
          set_index
          set_type
          weight_kg
          reps
          duration_seconds
          rest_seconds
        }
      }
    }
  }
`

export const EXPORT_MY_SCHEDULED_SESSIONS = `
  query ExportMyScheduledSessions($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: scheduled_sessions(
      where: { user_id: { _eq: $userId } }
      order_by: [{ created_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      title
      recurrence_type
      weekdays
      scheduled_date
      time_local
      start_date
      end_date
      is_active
      planned_loads
      created_at
    }
  }
`

export const EXPORT_MY_FRIENDSHIPS = `
  query ExportMyFriendships($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: friendships(
      where: { _or: [{ requester_id: { _eq: $userId } }, { addressee_id: { _eq: $userId } }] }
      order_by: [{ created_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      requester_id
      addressee_id
      invited_email
      status
      created_at
    }
  }
`

export const EXPORT_MY_FEED_POSTS = `
  query ExportMyFeedPosts($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: feed_posts(
      where: { user_id: { _eq: $userId } }
      order_by: [{ created_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      id
      workout_id
      format
      caption
      photo_file_id
      created_at
    }
  }
`

export const EXPORT_MY_BADGES = `
  query ExportMyBadges($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: user_badges(
      where: { user_id: { _eq: $userId } }
      order_by: [{ unlocked_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      badge_key
      unlocked_at
    }
  }
`

export const EXPORT_MY_SUBSCRIPTIONS = `
  query ExportMySubscriptions($userId: uuid!, $limit: Int!, $offset: Int!) {
    rows: subscriptions(
      where: { user_id: { _eq: $userId } }
      order_by: [{ created_at: asc }, { id: asc }]
      limit: $limit
      offset: $offset
    ) {
      tier
      status
      billing_period
      current_period_end
      provider
      trial_consumed_at
      created_at
      updated_at
    }
  }
`
