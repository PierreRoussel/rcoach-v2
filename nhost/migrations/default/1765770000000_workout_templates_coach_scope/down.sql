DROP INDEX IF EXISTS public.workout_templates_user_scope_idx;
ALTER TABLE public.workout_templates DROP CONSTRAINT IF EXISTS workout_templates_scope_check;
ALTER TABLE public.workout_templates DROP COLUMN IF EXISTS scope;
