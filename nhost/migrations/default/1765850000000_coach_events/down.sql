DROP TRIGGER IF EXISTS workouts_coach_events ON public.workouts;
DROP FUNCTION IF EXISTS public.workouts_emit_coach_event();
DROP TRIGGER IF EXISTS coach_clients_events ON public.coach_clients;
DROP FUNCTION IF EXISTS public.coach_clients_emit_event();
DROP TABLE IF EXISTS public.coach_events;
