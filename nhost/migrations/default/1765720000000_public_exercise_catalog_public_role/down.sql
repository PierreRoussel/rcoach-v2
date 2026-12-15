DROP FUNCTION IF EXISTS public.list_public_exercises(text, uuid, integer, integer);

CREATE FUNCTION public.list_public_exercises(
  p_muscle_group text DEFAULT NULL,
  p_exercise_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 100,
  p_offset integer DEFAULT 0
)
RETURNS public.graphql_jsonb_result
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.graphql_jsonb_result;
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

DROP TABLE IF EXISTS public.public_catalog_jsonb_result;
