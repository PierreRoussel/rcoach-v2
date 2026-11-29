ALTER TABLE public.workout_template_exercises
  ADD COLUMN IF NOT EXISTS tracking_mode TEXT;

ALTER TABLE public.workout_exercises
  ADD COLUMN IF NOT EXISTS tracking_mode TEXT;

ALTER TABLE public.program_exercises
  ADD COLUMN IF NOT EXISTS tracking_mode TEXT;

UPDATE public.workout_template_exercises AS line
SET tracking_mode = exercise.tracking_mode
FROM public.exercises AS exercise
WHERE exercise.id = line.exercise_id
  AND line.tracking_mode IS NULL;

UPDATE public.workout_exercises AS line
SET tracking_mode = exercise.tracking_mode
FROM public.exercises AS exercise
WHERE exercise.id = line.exercise_id
  AND line.tracking_mode IS NULL;

UPDATE public.program_exercises AS line
SET tracking_mode = exercise.tracking_mode
FROM public.exercises AS exercise
WHERE exercise.id = line.exercise_id
  AND line.tracking_mode IS NULL;

UPDATE public.workout_template_exercises
SET tracking_mode = COALESCE(NULLIF(trim(tracking_mode), ''), 'auto')
WHERE tracking_mode IS NULL;

UPDATE public.workout_exercises
SET tracking_mode = COALESCE(NULLIF(trim(tracking_mode), ''), 'auto')
WHERE tracking_mode IS NULL;

UPDATE public.program_exercises
SET tracking_mode = COALESCE(NULLIF(trim(tracking_mode), ''), 'auto')
WHERE tracking_mode IS NULL;

ALTER TABLE public.workout_template_exercises
  DROP CONSTRAINT IF EXISTS workout_template_exercises_tracking_mode_check;

ALTER TABLE public.workout_template_exercises
  ADD CONSTRAINT workout_template_exercises_tracking_mode_check
  CHECK (
    tracking_mode IN (
      'auto',
      'weighted',
      'bodyweight',
      'timed',
      'cardio',
      'loaded_timed'
    )
  );

ALTER TABLE public.workout_exercises
  DROP CONSTRAINT IF EXISTS workout_exercises_tracking_mode_check;

ALTER TABLE public.workout_exercises
  ADD CONSTRAINT workout_exercises_tracking_mode_check
  CHECK (
    tracking_mode IN (
      'auto',
      'weighted',
      'bodyweight',
      'timed',
      'cardio',
      'loaded_timed'
    )
  );

ALTER TABLE public.program_exercises
  DROP CONSTRAINT IF EXISTS program_exercises_tracking_mode_check;

ALTER TABLE public.program_exercises
  ADD CONSTRAINT program_exercises_tracking_mode_check
  CHECK (
    tracking_mode IN (
      'auto',
      'weighted',
      'bodyweight',
      'timed',
      'cardio',
      'loaded_timed'
    )
  );

ALTER TABLE public.workout_template_exercises
  ALTER COLUMN tracking_mode SET DEFAULT 'auto';

ALTER TABLE public.workout_exercises
  ALTER COLUMN tracking_mode SET DEFAULT 'auto';

ALTER TABLE public.program_exercises
  ALTER COLUMN tracking_mode SET DEFAULT 'auto';

ALTER TABLE public.workout_template_exercises
  ALTER COLUMN tracking_mode SET NOT NULL;

ALTER TABLE public.workout_exercises
  ALTER COLUMN tracking_mode SET NOT NULL;

ALTER TABLE public.program_exercises
  ALTER COLUMN tracking_mode SET NOT NULL;
