-- « Restaurer » un client : une relation terminée redevient une simple invitation, sans
-- athlète rattaché, jusqu'à ce que l'athlète accepte de nouveau (coach-invite-respond).
-- Garde additive : aucune donnée existante modifiée. Ne s'applique qu'aux requêtes portant
-- une session utilisateur Hasura (les functions en secret admin et l'auth Nhost passent).
-- Une relation active repassée en attente par le coach suit la même règle.

CREATE OR REPLACE FUNCTION public.coach_clients_restore_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'pending'
    AND OLD.status IS DISTINCT FROM 'pending'
    AND NEW.athlete_id IS NOT NULL
    AND public.request_hasura_user_id() IS NOT NULL
  THEN
    NEW.athlete_id := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS coach_clients_restore_guard ON public.coach_clients;

CREATE TRIGGER coach_clients_restore_guard
  BEFORE UPDATE ON public.coach_clients
  FOR EACH ROW
  EXECUTE FUNCTION public.coach_clients_restore_guard();
