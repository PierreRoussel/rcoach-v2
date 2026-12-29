/** Données brutes lues pour l'export RGPD (une clé par domaine). */

export type ExportAccount = {
  id: string
  email: string | null
  display_name: string | null
  locale: string | null
  email_verified: boolean | null
  created_at: string | null
}

export type ExportWeightEntry = {
  id: string
  weight_kg: number
  logged_at: string
  source: string | null
}

export type ExportWaistEntry = {
  id: string
  waist_cm: number
  logged_at: string
  source: string | null
}

export type ExportSet = {
  set_index: number
  set_type: string | null
  weight_kg: number | null
  reps: number | null
  distance_km: number | null
  duration_seconds: number | null
  rpe: number | null
  completed_at: string | null
}

export type ExportWorkoutExercise = {
  sort_order: number
  superset_id: number | null
  notes: string | null
  exercise: { name: string; name_fr: string | null } | null
  sets: ExportSet[]
}

export type ExportWorkout = {
  id: string
  title: string | null
  started_at: string
  ended_at: string | null
  notes: string | null
  session_mode: string | null
  created_at: string | null
  /** Séance allégée. */
  adjustment?: { level: string } | null
  heart_rate: {
    avg_bpm: number | null
    max_bpm: number | null
    reference_max_bpm: number | null
    zone_minutes: unknown
    per_minute: unknown
  } | null
  workout_exercises: ExportWorkoutExercise[]
}

export type ExportMealLogEntry = {
  id: string
  logged_date: string
  meal_type: string
  custom_name: string | null
  quantity_g: number | null
  servings: number | null
  calories: number | null
  carbs_g: number | null
  protein_g: number | null
  fat_g: number | null
  created_at: string | null
  food: { name: string; brand: string | null } | null
}

type Row = Record<string, unknown>

export type RawExportData = {
  /** Forme du jour et suivi du cycle, lus sur cet appareil seulement. */
  local_private_data?: Row | null
  /** Cours collectifs : mes réservations, et mes cours si je suis coach. */
  group_classes?: Row | null
  /** Séances d'autres sports : sport, durée active, distance, tours. */
  activities?: Row[]
  account: ExportAccount
  profile: Row | null
  heart_rate_settings: Row | null
  measurements: Row | null
  weight_goal: Row | null
  nutrition_settings: Row | null
  weight_entries: ExportWeightEntry[]
  waist_entries: ExportWaistEntry[]
  workouts: ExportWorkout[]
  meal_log: ExportMealLogEntry[]
  custom_foods: Row[]
  food_favorites: Row[]
  workout_templates: Row[]
  scheduled_sessions: Row[]
  friendships: Row[]
  feed_posts: Row[]
  badges: Row[]
  subscriptions: Row[]
  /** Consentement santé (Health Connect) mémorisé sur cet appareil. */
  local_health_data_consent_at: string | null
}
