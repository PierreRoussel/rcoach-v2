ALTER TABLE public.workouts
  DROP COLUMN IF EXISTS program_session_id,
  DROP COLUMN IF EXISTS coach_program_id;

ALTER TABLE public.workout_template_sets
  DROP COLUMN IF EXISTS target_rpe;

DROP TABLE IF EXISTS public.program_sessions;

ALTER TABLE public.programs
  DROP CONSTRAINT IF EXISTS programs_status_check;

ALTER TABLE public.programs
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS start_date,
  DROP COLUMN IF EXISTS duration_weeks,
  DROP COLUMN IF EXISTS athlete_id;