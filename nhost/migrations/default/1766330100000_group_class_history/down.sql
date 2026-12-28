-- Les séances automatiques restent dans l'historique, sans lien avec le cours.
DROP TRIGGER IF EXISTS workouts_link_group_class ON public.workouts;
DROP TRIGGER IF EXISTS workouts_replace_group_class_auto ON public.workouts;
DROP TRIGGER IF EXISTS workouts_dismiss_group_class ON public.workouts;

CREATE OR REPLACE FUNCTION public.workouts_emit_coach_event()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.coach_events (coach_id, athlete_id, kind, workout_id)
  SELECT cc.coach_id, NEW.user_id, 'workout_completed', NEW.id
  FROM public.coach_clients cc
  WHERE cc.athlete_id = NEW.user_id AND cc.status = 'active';
  RETURN NEW;
END;
$$;

DROP FUNCTION IF EXISTS public.gc_move_workout_extras;
DROP FUNCTION IF EXISTS public.gc_overlap;
DROP FUNCTION IF EXISTS public.gc_create_history;
DROP FUNCTION IF EXISTS public.gc_remove_history;
DROP FUNCTION IF EXISTS public.workouts_link_group_class;
DROP FUNCTION IF EXISTS public.workouts_replace_group_class_auto;
DROP FUNCTION IF EXISTS public.workouts_dismiss_group_class;
DROP FUNCTION IF EXISTS public.set_group_class_attendance;
DROP FUNCTION IF EXISTS public.confirm_my_attendance;
DROP FUNCTION IF EXISTS public.check_in_with_qr;
DROP FUNCTION IF EXISTS public.gc_booking_history;
DROP FUNCTION IF EXISTS public.merge_group_class_workout;
DROP FUNCTION IF EXISTS public.detach_group_class_workout;
DROP FUNCTION IF EXISTS public.get_group_class_workout;
DROP FUNCTION IF EXISTS public.export_my_group_class_data;
DROP FUNCTION IF EXISTS public.process_group_class_jobs;
DROP FUNCTION IF EXISTS public.claim_group_class_notifications;

DROP TABLE IF EXISTS public.workout_feedback;
ALTER TABLE public.workouts DROP COLUMN IF EXISTS group_class_session_id, DROP COLUMN IF EXISTS source;
