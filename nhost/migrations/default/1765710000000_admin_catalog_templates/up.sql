-- Admin-managed official catalogue: an admin composes a regular template with the
-- template editor, then publishes it. The server snapshots it into a system-owned
-- template (user_id IS NULL) so later edits/deletion of the admin's own template
-- never break the catalogue, and the copy does not count toward the admin's cap.
-- Template copy logic is shared with import_catalog_template.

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

CREATE OR REPLACE FUNCTION public.import_catalog_template(p_slug text)
RETURNS public.workout_templates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  catalog_row public.catalog_session_templates;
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

  RETURN public._copy_workout_template(
    catalog_row.source_workout_template_id,
    uid,
    catalog_row.title_fr
  );
END;
$$;

-- Deletes a system-owned source template once no catalogue entry points to it.
CREATE OR REPLACE FUNCTION public._delete_orphan_catalog_source(p_template_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.workout_templates AS t
  WHERE t.id = p_template_id
    AND t.user_id IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM public.catalog_session_templates AS c
      WHERE c.source_workout_template_id = t.id
    );
$$;

-- Create or update a catalogue entry (upsert by slug). p_source_template_id:
-- the admin's own template to snapshot (required on creation, NULL keeps content).
CREATE OR REPLACE FUNCTION public.admin_save_catalog_template(
  p_slug text,
  p_title_fr text,
  p_description_fr text,
  p_level text,
  p_duration_minutes integer,
  p_goal_tags jsonb,
  p_sort_order integer,
  p_is_published boolean,
  p_source_template_id uuid
)
RETURNS public.catalog_session_templates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  existing public.catalog_session_templates;
  source_tpl public.workout_templates;
  snapshot public.workout_templates;
  target_source_id uuid;
  tags text[];
  saved public.catalog_session_templates;
BEGIN
  uid := public.request_hasura_user_id();

  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.is_request_admin() THEN
    RAISE EXCEPTION 'admin_only';
  END IF;

  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR length(p_slug) > 80 THEN
    RAISE EXCEPTION 'catalog_invalid_slug';
  END IF;

  IF p_title_fr IS NULL OR btrim(p_title_fr) = '' THEN
    RAISE EXCEPTION 'catalog_title_required';
  END IF;

  IF p_level IS NULL OR p_level NOT IN ('debutant', 'intermediaire', 'avance') THEN
    RAISE EXCEPTION 'catalog_invalid_level';
  END IF;

  IF p_duration_minutes IS NOT NULL AND (p_duration_minutes < 1 OR p_duration_minutes > 300) THEN
    RAISE EXCEPTION 'catalog_invalid_duration';
  END IF;

  SELECT COALESCE(array_agg(value), '{}')
  INTO tags
  FROM jsonb_array_elements_text(COALESCE(p_goal_tags, '[]'::jsonb)) AS value;

  SELECT * INTO existing FROM public.catalog_session_templates WHERE slug = p_slug;

  IF p_source_template_id IS NOT NULL THEN
    SELECT *
    INTO source_tpl
    FROM public.workout_templates AS t
    WHERE t.id = p_source_template_id
      AND (t.user_id = uid OR t.user_id IS NULL);

    IF source_tpl.id IS NULL THEN
      RAISE EXCEPTION 'catalog_source_not_found';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.workout_template_exercises WHERE template_id = source_tpl.id
    ) THEN
      RAISE EXCEPTION 'catalog_source_empty';
    END IF;

    -- Private custom exercises would be invisible (or unusable) for other users.
    IF EXISTS (
      SELECT 1
      FROM public.workout_template_exercises AS e
      JOIN public.exercises AS x ON x.id = e.exercise_id
      WHERE e.template_id = source_tpl.id
        AND x.is_public IS DISTINCT FROM true
    ) THEN
      RAISE EXCEPTION 'catalog_private_exercise';
    END IF;

    snapshot := public._copy_workout_template(source_tpl.id, NULL, btrim(p_title_fr));
    target_source_id := snapshot.id;
  ELSIF existing.id IS NOT NULL THEN
    target_source_id := existing.source_workout_template_id;
    UPDATE public.workout_templates
    SET name = btrim(p_title_fr), updated_at = now()
    WHERE id = target_source_id AND user_id IS NULL;
  ELSE
    RAISE EXCEPTION 'catalog_source_required';
  END IF;

  INSERT INTO public.catalog_session_templates (
    slug,
    title_fr,
    description_fr,
    level,
    duration_minutes,
    goal_tags,
    source_workout_template_id,
    is_published,
    sort_order
  )
  VALUES (
    p_slug,
    btrim(p_title_fr),
    NULLIF(btrim(COALESCE(p_description_fr, '')), ''),
    p_level,
    p_duration_minutes,
    tags,
    target_source_id,
    COALESCE(p_is_published, false),
    COALESCE(p_sort_order, 0)
  )
  ON CONFLICT (slug) DO UPDATE
  SET
    title_fr = EXCLUDED.title_fr,
    description_fr = EXCLUDED.description_fr,
    level = EXCLUDED.level,
    duration_minutes = EXCLUDED.duration_minutes,
    goal_tags = EXCLUDED.goal_tags,
    source_workout_template_id = EXCLUDED.source_workout_template_id,
    is_published = EXCLUDED.is_published,
    sort_order = EXCLUDED.sort_order,
    updated_at = now()
  RETURNING * INTO saved;

  IF existing.id IS NOT NULL
     AND existing.source_workout_template_id IS DISTINCT FROM target_source_id THEN
    PERFORM public._delete_orphan_catalog_source(existing.source_workout_template_id);
  END IF;

  RETURN saved;
END;
$$;

-- Removes a catalogue entry and its system source template. Users' imported copies stay.
CREATE OR REPLACE FUNCTION public.admin_delete_catalog_template(p_slug text)
RETURNS public.catalog_session_templates
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted public.catalog_session_templates;
BEGIN
  IF public.request_hasura_user_id() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT public.is_request_admin() THEN
    RAISE EXCEPTION 'admin_only';
  END IF;

  DELETE FROM public.catalog_session_templates
  WHERE slug = p_slug
  RETURNING * INTO deleted;

  IF deleted.id IS NULL THEN
    RAISE EXCEPTION 'catalog_template_not_found';
  END IF;

  PERFORM public._delete_orphan_catalog_source(deleted.source_workout_template_id);

  RETURN deleted;
END;
$$;
