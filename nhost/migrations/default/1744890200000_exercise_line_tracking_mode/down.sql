ALTER TABLE public.workout_template_exercises
  DROP CONSTRAINT IF EXISTS workout_template_exercises_tracking_mode_check;

ALTER TABLE public.workout_exercises
  DROP CONSTRAINT IF EXISTS workout_exercises_tracking_mode_check;

ALTER TABLE public.program_exercises
  DROP CONSTRAINT IF EXISTS program_exercises_tracking_mode_check;

ALTER TABLE public.workout_template_exercises
  DROP COLUMN IF EXISTS tracking_mode;

ALTER TABLE public.workout_exercises
  DROP COLUMN IF EXISTS tracking_mode;

ALTER TABLE public.program_exercises
  DROP COLUMN IF EXISTS tracking_mode;
