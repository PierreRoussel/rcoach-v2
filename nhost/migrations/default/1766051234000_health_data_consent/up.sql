-- Consentement explicite aux données de santé (RGPD art. 9.2.a) lors de
-- l'activation de Health Connect. Horodatage stocké à côté du consentement
-- CGU (profiles.terms_accepted_at). Additif : colonne nullable, les comptes
-- existants ne sont pas bloqués (consentement demandé à la prochaine activation).

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS health_data_consent_at timestamptz;

COMMENT ON COLUMN public.profiles.health_data_consent_at IS
  'Dernier consentement explicite aux données de santé (Health Connect). NULL = jamais donné ou retiré.';

-- p_granted = true : consentement (horodaté) ; false : retrait (remis à NULL).
-- Retourne l'instant de l'enregistrement.
CREATE OR REPLACE FUNCTION public.record_health_data_consent(p_granted boolean)
RETURNS public.graphql_timestamptz_result
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  recorded_at timestamptz := now();
  result public.graphql_timestamptz_result;
BEGIN
  uid := public.request_hasura_user_id();

  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.profiles
  SET health_data_consent_at = CASE WHEN p_granted THEN recorded_at ELSE NULL END
  WHERE id = uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  result.value := recorded_at;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.record_health_data_consent(boolean) FROM PUBLIC;
