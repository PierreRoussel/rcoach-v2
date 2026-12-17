CREATE OR REPLACE FUNCTION public.coach_clients_reset_sharing()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status <> 'active' THEN
    NEW.share_body_metrics := false;
    NEW.share_nutrition := false;
  END IF;
  RETURN NEW;
END;
$$;

ALTER TABLE public.coach_clients
  DROP COLUMN IF EXISTS sharing_requested_at;
