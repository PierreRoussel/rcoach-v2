-- Anonymous-safe catalog read for marketing / SEO (no created_by, filtered public rows).

CREATE OR REPLACE FUNCTION public.list_public_exercises_jsonb(
  p_muscle_group text DEFAULT NULL,
  p_exercise_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 100,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(row_data ORDER BY sort_name),
    '[]'::jsonb
  )
  FROM (
    SELECT
      jsonb_build_object(
        'id', e.id,
        'name', e.name,
        'nameFr', e.name_fr,
        'muscleGroup', e.muscle_group,
        'equipment', e.equipment,
        'descriptionFr',
          CASE
            WHEN e.content_status = 'ready' THEN e.description_fr
            ELSE NULL
          END,
        'coachingCues',
          CASE
            WHEN e.content_status IN ('ready', 'partial') THEN e.coaching_cues
            ELSE NULL
          END,
        'demoFileId', e.demo_file_id,
        'demoPosterFileId', e.demo_poster_file_id,
        'contentStatus', e.content_status
      ) AS row_data,
      lower(COALESCE(NULLIF(trim(e.name_fr), ''), e.name)) AS sort_name
    FROM public.exercises AS e
    WHERE e.is_public IS TRUE
      AND e.content_status IN ('ready', 'partial')
      AND (p_muscle_group IS NULL OR e.muscle_group = p_muscle_group)
      AND (p_exercise_id IS NULL OR e.id = p_exercise_id)
    ORDER BY sort_name
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200)
    OFFSET GREATEST(COALESCE(p_offset, 0), 0)
  ) AS page;
$$;

CREATE OR REPLACE FUNCTION public.list_public_exercises(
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
GRANT EXECUTE ON FUNCTION public.list_public_exercises(text, uuid, integer, integer) TO anon, authenticated;