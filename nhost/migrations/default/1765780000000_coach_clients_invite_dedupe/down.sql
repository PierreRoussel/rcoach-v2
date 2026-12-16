DROP TRIGGER IF EXISTS coach_clients_normalize_trg ON public.coach_clients;
DROP FUNCTION IF EXISTS public.coach_clients_normalize();
DROP INDEX IF EXISTS public.coach_clients_coach_email_live_uidx;
ALTER TABLE public.coach_clients
  DROP COLUMN IF EXISTS invite_count,
  DROP COLUMN IF EXISTS last_invited_at,
  DROP COLUMN IF EXISTS archived_at;
