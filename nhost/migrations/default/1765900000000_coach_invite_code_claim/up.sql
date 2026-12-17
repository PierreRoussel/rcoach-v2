-- P2-02 : invitation reçue sur une autre adresse que celle du compte.
-- Pas de lien d'acceptation porteur : le coach transmet un code (hors email),
-- l'athlète le saisit (« réclamation »), puis le coach CONFIRME en voyant
-- l'adresse du compte qui réclame. Code seul ou réclamation seule ≠ relation.
ALTER TABLE public.coach_clients
  ADD COLUMN IF NOT EXISTS invite_code text
    DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  ADD COLUMN IF NOT EXISTS claimed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS claimed_email text,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz;

-- Lignes existantes : un code par invitation en attente.
UPDATE public.coach_clients
SET invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
WHERE invite_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS coach_clients_invite_code_key
  ON public.coach_clients (invite_code)
  WHERE invite_code IS NOT NULL;

-- Une réclamation n'a de sens que sur une invitation en attente.
CREATE OR REPLACE FUNCTION public.coach_clients_clear_claim()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status <> 'pending' THEN
    NEW.claimed_by := NULL;
    NEW.claimed_email := NULL;
    NEW.claimed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS coach_clients_clear_claim ON public.coach_clients;
CREATE TRIGGER coach_clients_clear_claim
BEFORE UPDATE OF status ON public.coach_clients
FOR EACH ROW
EXECUTE FUNCTION public.coach_clients_clear_claim();
