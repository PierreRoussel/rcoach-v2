-- Restore the standalone import_catalog_template (1765690000000) and drop admin catalogue RPCs.

DROP FUNCTION IF EXISTS public.admin_delete_catalog_template(text);
DROP FUNCTION IF EXISTS public.admin_save_catalog_template(
  text, text, text, text, integer, jsonb, integer, boolean, uuid
);
DROP FUNCTION IF EXISTS public._delete_orphan_catalog_source(uuid);

CREATE OR REPLACE FUNCTION public.import_catalog_template(p_slug text)
RETURNS public.workout_templates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  catalog_row public.catalog_session_templates;
  source_tpl public.workout_templates;
  created_tpl public.workout_templates;
  src_ex public.workout_template_exercises;
  new_ex_id uuid;
  src_set public.workout_template_sets;
BEGIN
  uid := public.request_hasura_user_id();

  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT *
  INTO catalog_row
  FROM public.catalog_session_templates AS c
  WHERE c.slug = p_slug
    AND c.is_published = true;

  IF catalog_row.id IS NULL THEN
    RAISE EXCEPTION 'catalog_template_not_found';
  END IF;

  SELECT *
  INTO source_tpl
  FROM public.workout_templates AS t
  WHERE t.id = catalog_row.source_workout_template_id;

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
    uid,
    catalog_row.title_fr,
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

    FOR src_set IN
      SELECT *
      FROM public.workout_template_sets AS s
      WHERE s.template_exercise_id = src_ex.id
      ORDER BY s.set_index ASC
    LOOP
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
      VALUES (
        new_ex_id,
        src_set.set_index,
        src_set.weight_kg,
        src_set.reps,
        src_set.rest_seconds,
        src_set.set_type,
        src_set.duration_seconds,
        src_set.target_rpe
      );
    END LOOP;
  END LOOP;

  RETURN created_tpl;
END;
$$;

DROP FUNCTION IF EXISTS public._copy_workout_template(uuid, uuid, text);
