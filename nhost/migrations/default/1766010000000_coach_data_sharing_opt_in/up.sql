-- Spec coach-athlete-consent / adr-coach-data-sharing-opt-in (décision 2026-12-17).
-- Poids, tour de taille, mensurations et nutrition : partagés au coach seulement
-- si l'athlète l'active, relation par relation. Désactivé par défaut, y compris
-- pour les relations déjà actives (le coach perd l'accès jusqu'à l'opt-in).
-- L'athlète modifie ces drapeaux via la fonction coach-invite-respond (action
-- sharing) ; le coach n'a aucune permission d'écriture sur ces colonnes.

ALTER TABLE public.coach_clients
  ADD COLUMN IF NOT EXISTS share_body_metrics boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS share_nutrition boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.coach_clients.share_body_metrics IS
  'Opt-in athlète : le coach lit poids, tour de taille et mensurations.';
COMMENT ON COLUMN public.coach_clients.share_nutrition IS
  'Opt-in athlète : le coach lit le journal alimentaire et les objectifs nutrition.';

-- Hors relation active (invitation, fin de relation), aucun partage possible.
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

DROP TRIGGER IF EXISTS coach_clients_reset_sharing ON public.coach_clients;

CREATE TRIGGER coach_clients_reset_sharing
BEFORE INSERT OR UPDATE ON public.coach_clients
FOR EACH ROW
EXECUTE FUNCTION public.coach_clients_reset_sharing();
