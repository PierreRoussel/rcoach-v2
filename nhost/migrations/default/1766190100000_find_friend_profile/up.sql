-- H1 (audit sécurité) : l'annuaire des profils n'est plus lisible par tous les connectés.
-- La recherche d'un ami par code ami (ou email exact) passe par cette fonction, qui ne
-- renvoie qu'un profil réduit sur correspondance exacte, avec une limite de 30 recherches
-- par heure et par compte contre l'énumération des codes. Additive : aucune table modifiée.

CREATE OR REPLACE FUNCTION public.find_friend_profile(
  p_code text DEFAULT NULL,
  p_email text DEFAULT NULL
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  attempts integer;
  v_code text := upper(btrim(COALESCE(p_code, '')));
  v_email text := lower(btrim(COALESCE(p_email, '')));
  v_profile jsonb;
  result public.graphql_jsonb_result;
BEGIN
  uid := public.request_hasura_user_id();

  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF v_code = '' AND v_email = '' THEN
    result.value := '{}'::jsonb;
    RETURN result;
  END IF;

  SELECT r.count INTO attempts
  FROM public.consume_rate_limit('find-friend-profile:' || uid::text, 3600) AS r;

  IF attempts > 30 THEN
    RAISE EXCEPTION 'Trop de recherches d''amis. Réessayez dans une heure.';
  END IF;

  IF v_code <> '' THEN
    SELECT jsonb_build_object(
      'id', p.id,
      'display_name', p.display_name,
      'avatar_url', p.avatar_url,
      'friend_code', p.friend_code
    )
    INTO v_profile
    FROM public.profiles AS p
    WHERE p.friend_code = v_code
    LIMIT 1;
  ELSE
    -- Par email : identifiant seul. Le front n'en a besoin que pour créer la demande ;
    -- ne pas renvoyer nom, avatar ni code ami limite ce qu'apprend quelqu'un qui teste
    -- des adresses (audit S2). L'existence du compte reste déductible : assumé,
    -- documenté dans le registre RGPD.
    SELECT jsonb_build_object('id', p.id)
    INTO v_profile
    FROM public.profiles AS p
    WHERE lower(p.email) = v_email
    LIMIT 1;
  END IF;

  result.value := COALESCE(v_profile, '{}'::jsonb);
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.find_friend_profile(text, text) FROM PUBLIC;
-- Accès GraphQL : rôle Hasura user (metadata).
