ALTER TABLE public.scheduled_sessions
  DROP CONSTRAINT IF EXISTS scheduled_sessions_planned_loads_object;
ALTER TABLE public.scheduled_sessions
  DROP COLUMN IF EXISTS planned_loads;
