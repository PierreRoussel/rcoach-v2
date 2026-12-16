DROP FUNCTION IF EXISTS public.reserve_ai_usage_event(uuid, text, timestamptz, integer);
DROP FUNCTION IF EXISTS public.reserve_session_import(uuid, text, timestamptz, integer);
DELETE FROM public.session_imports WHERE status = 'pending';
ALTER TABLE public.session_imports
  DROP CONSTRAINT IF EXISTS session_imports_status_check;
ALTER TABLE public.session_imports
  ADD CONSTRAINT session_imports_status_check
    CHECK (status IN ('success', 'empty', 'invalid', 'error'));
