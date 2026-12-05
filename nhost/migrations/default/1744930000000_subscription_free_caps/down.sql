DROP TRIGGER IF EXISTS trg_enforce_free_active_program_cap ON public.scheduled_sessions;
DROP FUNCTION IF EXISTS public.enforce_free_active_program_cap();

DROP TRIGGER IF EXISTS trg_enforce_free_workout_template_cap ON public.workout_templates;
DROP FUNCTION IF EXISTS public.enforce_free_workout_template_cap();

DROP FUNCTION IF EXISTS public.user_has_active_premium(uuid);
