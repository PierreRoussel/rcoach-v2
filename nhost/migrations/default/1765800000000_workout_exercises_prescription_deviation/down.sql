ALTER TABLE public.workout_exercises
  DROP COLUMN IF EXISTS skipped,
  DROP COLUMN IF EXISTS deviation_reason,
  DROP COLUMN IF EXISTS prescribed_exercise_id;
