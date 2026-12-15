-- Remove system-owned catalogue seed, then restore NOT NULL on workout_templates.user_id.

DELETE FROM public.catalog_session_templates
WHERE source_workout_template_id IN (
  SELECT id FROM public.workout_templates WHERE user_id IS NULL
);

DELETE FROM public.workout_templates
WHERE user_id IS NULL;

ALTER TABLE public.workout_templates
  ALTER COLUMN user_id SET NOT NULL;
