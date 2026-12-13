ALTER TABLE public.program_sessions
  ADD COLUMN IF NOT EXISTS time_local TIME NULL;
