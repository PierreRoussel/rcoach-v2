-- Spec coach-athlete-consent : le coach peut demander le partage des données de santé.
-- Date de la dernière demande (anti-relance : 7 jours, contrôlé par coach-invite-respond).
-- Effacée quand l'athlète répond (partage modifié ou demande ignorée) et hors relation active.

ALTER TABLE public.coach_clients
  ADD COLUMN IF NOT EXISTS sharing_requested_at timestamptz;

COMMENT ON COLUMN public.coach_clients.sharing_requested_at IS
  'Dernière demande de partage des données de santé par le coach (null = aucune en attente).';

CREATE OR REPLACE FUNCTION public.coach_clients_reset_sharing()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status <> 'active' THEN
    NEW.share_body_metrics := false;
    NEW.share_nutrition := false;
    NEW.sharing_requested_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
