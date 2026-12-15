-- Le catalogue public (/exercices) était vide pour les visiteurs anonymes :
-- list_public_exercises retournait public.graphql_jsonb_result, table sans
-- permission select pour le rôle Hasura `public`. Hasura n'expose une fonction
-- à un rôle que s'il peut lire sa table de retour → champ absent du schéma
-- anonyme → le front retombait silencieusement sur une liste vide.
--
-- On ne donne PAS le select `public` sur graphql_jsonb_result : cette table est
-- aussi le type de retour des fonctions admin (admin_platform_metrics, …), qui
-- deviendraient appelables anonymement si les permissions de fonctions sont
-- inférées. On utilise une table de retour dédiée au catalogue public.

CREATE TABLE IF NOT EXISTS public.public_catalog_jsonb_result (
  value jsonb NOT NULL
);

DROP FUNCTION IF EXISTS public.list_public_exercises(text, uuid, integer, integer);

CREATE FUNCTION public.list_public_exercises(
  p_muscle_group text DEFAULT NULL,
  p_exercise_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 100,
  p_offset integer DEFAULT 0
)
RETURNS public.public_catalog_jsonb_result
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.public_catalog_jsonb_result;
BEGIN
  result.value := public.list_public_exercises_jsonb(
    p_muscle_group,
    p_exercise_id,
    p_limit,
    p_offset
  );
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.list_public_exercises(text, uuid, integer, integer) FROM PUBLIC;
