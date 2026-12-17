export type CoachIllustrationSource =
  | 'catalog_demo'
  | 'catalog_poster'
  | 'coach_upload'

export type CoachPrescriptionSet = {
  id?: string
  set_index: number
  weight_kg?: number | null
  reps?: number | null
  rest_seconds: number
  set_type: 'normal' | 'warmup' | 'failure'
  target_rpe?: number | null
}

export type CoachPrescriptionExercise = {
  id?: string
  sort_order: number
  exercise_id: string
  template_exercise_id?: string | null
  /** Colonne absente avant migration : fallback `prescription-line-schema`. */
  equipment?: string | null
  tracking_mode?: string | null
  coach_comment?: string | null
  illustration_file_id?: string | null
  illustration_source?: CoachIllustrationSource | null
  coach_prescription_sets?: CoachPrescriptionSet[]
  exercise?: {
    id: string
    name: string
    name_fr?: string | null
    muscle_group?: string | null
    secondary_muscle_groups?: string[] | null
    equipment?: string | null
    tracking_mode?: string | null
    demo_file_id?: string | null
    demo_poster_file_id?: string | null
  } | null
}

export type CoachPrescription = {
  id: string
  coach_id: string
  athlete_id?: string | null
  workout_template_id?: string | null
  program_day_id?: string | null
  title: string
  starts_on?: string | null
  duration_weeks?: number | null
  created_at?: string
  updated_at?: string
  coach_prescription_exercises: CoachPrescriptionExercise[]
  athlete?: {
    id: string
    display_name?: string | null
  } | null
  coach?: {
    id: string
    display_name?: string | null
  } | null
}

export type CoachExerciseOverlay = {
  prescriptionExerciseId?: string | null
  coachComment?: string | null
  illustrationFileId?: string | null
  illustrationSource?: CoachIllustrationSource | null
}

export const MAX_COACH_COMMENT_LENGTH = 2_000