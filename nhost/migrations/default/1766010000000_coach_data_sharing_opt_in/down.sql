DROP TRIGGER IF EXISTS coach_clients_reset_sharing ON public.coach_clients;
DROP FUNCTION IF EXISTS public.coach_clients_reset_sharing();

ALTER TABLE public.coach_clients
  DROP COLUMN IF EXISTS share_nutrition,
  DROP COLUMN IF EXISTS share_body_metrics;
