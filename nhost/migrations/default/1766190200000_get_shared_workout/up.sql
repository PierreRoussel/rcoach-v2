-- H2 (audit sécurité) : le rôle public pouvait lister TOUTES les séances partagées
-- (notes, séries, fréquence cardiaque) sans connaître leur lien. Une séance partagée se lit
-- désormais uniquement par son jeton, via cette fonction ; la metadata retire ensuite les
-- select `public` sur workouts / workout_exercises / sets / workout_heart_rate.
-- Additive : aucune table ni colonne modifiée. Même forme JSON que l'ancienne requête
-- GraphQL (GET_SHARED_WORKOUT_BY_TOKEN + GET_SHARED_WORKOUT_STORY_EXTRAS).

CREATE OR REPLACE FUNCTION public.get_shared_workout_jsonb(p_token uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', w.id,
    'title', w.title,
    'started_at', w.started_at,
    'ended_at', w.ended_at,
    'notes', w.notes,
    'share_token', w.share_token,
    'user', (
      SELECT jsonb_build_object('display_name', p.display_name)
      FROM public.profiles AS p
      WHERE p.id = w.user_id
    ),
    'workout_exercises', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', we.id,
          'sort_order', we.sort_order,
          'equipment', we.equipment,
          'tracking_mode', we.tracking_mode,
          'exercise', (
            SELECT jsonb_build_object(
              'id', e.id,
              'name', e.name,
              'name_fr', e.name_fr,
              'muscle_group', e.muscle_group,
              'secondary_muscle_groups', e.secondary_muscle_groups,
              'equipment', e.equipment
            )
            FROM public.exercises AS e
            WHERE e.id = we.exercise_id
          ),
          'sets', COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'set_index', s.set_index,
                'weight_kg', s.weight_kg,
                'reps', s.reps,
                'set_type', s.set_type,
                'duration_seconds', s.duration_seconds,
                'distance_km', s.distance_km,
                'rpe', s.rpe,
                'completed_at', s.completed_at
              )
              ORDER BY s.set_index
            )
            FROM public.sets AS s
            WHERE s.workout_exercise_id = we.id
          ), '[]'::jsonb)
        )
        ORDER BY we.sort_order
      )
      FROM public.workout_exercises AS we
      WHERE we.workout_id = w.id
    ), '[]'::jsonb),
    'heart_rate', (
      SELECT jsonb_build_object(
        'per_minute', hr.per_minute,
        'zone_minutes', hr.zone_minutes,
        'avg_bpm', hr.avg_bpm,
        'max_bpm', hr.max_bpm,
        'reference_max_bpm', hr.reference_max_bpm
      )
      FROM public.workout_heart_rate AS hr
      WHERE hr.workout_id = w.id
    )
  )
  FROM public.workouts AS w
  WHERE p_token IS NOT NULL
    AND w.share_token = p_token
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_shared_workout(p_token uuid)
RETURNS public.public_catalog_jsonb_result
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.public_catalog_jsonb_result;
BEGIN
  result.value := COALESCE(public.get_shared_workout_jsonb(p_token), 'null'::jsonb);
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_shared_workout_jsonb(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_shared_workout(uuid) FROM PUBLIC;
-- Accès GraphQL : rôles Hasura public et user (metadata).
