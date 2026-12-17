-- C1 (audit sécurité) : une amitié ne peut être « acceptée » que par son destinataire.
-- Garde additive : aucune colonne ni donnée modifiée. Ne s'applique qu'aux requêtes portant
-- une session utilisateur Hasura (les triggers internes, l'auth Nhost et le secret admin passent).

CREATE OR REPLACE FUNCTION public.guard_friendship_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  uid uuid;
BEGIN
  uid := public.request_hasura_user_id();

  IF uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status IS DISTINCT FROM 'pending' THEN
      RAISE EXCEPTION 'Une demande d''ami est toujours créée en attente';
    END IF;
    RETURN NEW;
  END IF;

  -- provision_user_profile() rattache une invitation par email au nouveau compte
  -- (addressee_id NULL -> utilisateur courant) : seul changement de participant permis.
  IF NEW.requester_id IS DISTINCT FROM OLD.requester_id
    OR NEW.invited_email IS DISTINCT FROM OLD.invited_email
    OR (
      NEW.addressee_id IS DISTINCT FROM OLD.addressee_id
      AND NOT (OLD.addressee_id IS NULL AND NEW.addressee_id = uid)
    ) THEN
    RAISE EXCEPTION 'Les participants d''une demande d''ami ne peuvent pas être modifiés';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.addressee_id IS NULL OR uid <> OLD.addressee_id THEN
      RAISE EXCEPTION 'Seul le destinataire peut répondre à une demande d''ami';
    END IF;
    IF OLD.status <> 'pending' OR NEW.status NOT IN ('accepted', 'declined') THEN
      RAISE EXCEPTION 'Cette demande d''ami n''est plus en attente';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS friendships_guard_changes ON public.friendships;

CREATE TRIGGER friendships_guard_changes
  BEFORE INSERT OR UPDATE ON public.friendships
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_friendship_changes();
