DROP TABLE IF EXISTS public.exercise_import_aliases;
DROP TABLE IF EXISTS public.session_imports;

CREATE OR REPLACE FUNCTION public._copy_workout_template(
  p_source_id uuid,
  p_owner_id uuid,
  p_name text
)
RETURNS public.workout_templates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  source_tpl public.workout_templates;
  created_tpl public.workout_templates;
  src_ex public.workout_template_exercises;
  new_ex_id uuid;
BEGIN
  SELECT * INTO source_tpl FROM public.workout_templates WHERE id = p_source_id;

  IF source_tpl.id IS NULL THEN
    RAISE EXCEPTION 'catalog_source_missing';
  END IF;

  INSERT INTO public.workout_templates (
    user_id,
    name,
    default_rest_seconds,
    session_mode,
    emom_interval_seconds,
    emom_total_minutes
  )
  VALUES (
    p_owner_id,
    p_name,
    source_tpl.default_rest_seconds,
    source_tpl.session_mode,
    source_tpl.emom_interval_seconds,
    source_tpl.emom_total_minutes
  )
  RETURNING * INTO created_tpl;

  FOR src_ex IN
    SELECT *
    FROM public.workout_template_exercises AS e
    WHERE e.template_id = source_tpl.id
    ORDER BY e.sort_order ASC, e.id ASC
  LOOP
    INSERT INTO public.workout_template_exercises (
      template_id,
      exercise_id,
      sort_order,
      superset_id,
      default_rest_seconds,
      target_reps,
      target_weight_kg,
      emom_group_id,
      equipment,
      tracking_mode
    )
    VALUES (
      created_tpl.id,
      src_ex.exercise_id,
      src_ex.sort_order,
      src_ex.superset_id,
      src_ex.default_rest_seconds,
      src_ex.target_reps,
      src_ex.target_weight_kg,
      src_ex.emom_group_id,
      src_ex.equipment,
      src_ex.tracking_mode
    )
    RETURNING id INTO new_ex_id;

    INSERT INTO public.workout_template_sets (
      template_exercise_id,
      set_index,
      weight_kg,
      reps,
      rest_seconds,
      set_type,
      duration_seconds,
      target_rpe
    )
    SELECT
      new_ex_id,
      s.set_index,
      s.weight_kg,
      s.reps,
      s.rest_seconds,
      s.set_type,
      s.duration_seconds,
      s.target_rpe
    FROM public.workout_template_sets AS s
    WHERE s.template_exercise_id = src_ex.id
    ORDER BY s.set_index ASC;
  END LOOP;

  RETURN created_tpl;
END;
$$;


ALTER TABLE public.workout_template_sets
  DROP CONSTRAINT IF EXISTS workout_template_sets_tempo_format,
  DROP CONSTRAINT IF EXISTS workout_template_sets_reps_max_range,
  DROP CONSTRAINT IF EXISTS workout_template_sets_percent_1rm_range,
  DROP CONSTRAINT IF EXISTS workout_template_sets_distance_range,
  DROP COLUMN IF EXISTS distance_m,
  DROP COLUMN IF EXISTS is_amrap,
  DROP COLUMN IF EXISTS target_percent_1rm,
  DROP COLUMN IF EXISTS tempo,
  DROP COLUMN IF EXISTS reps_max;

ALTER TABLE public.workout_template_exercises
  DROP COLUMN IF EXISTS notes;
