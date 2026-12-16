DROP TRIGGER IF EXISTS coach_clients_clear_claim ON public.coach_clients;
DROP FUNCTION IF EXISTS public.coach_clients_clear_claim();
DROP INDEX IF EXISTS public.coach_clients_invite_code_key;
ALTER TABLE public.coach_clients
  DROP COLUMN IF EXISTS claimed_at,
  DROP COLUMN IF EXISTS claimed_email,
  DROP COLUMN IF EXISTS claimed_by,
  DROP COLUMN IF EXISTS invite_code;
