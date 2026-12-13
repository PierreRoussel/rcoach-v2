-- Official session template catalogue (metadata + pointer to system-owned workout_templates).

CREATE TABLE public.catalog_session_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title_fr text NOT NULL,
  description_fr text,
  level text NOT NULL DEFAULT 'debutant'
    CHECK (level IN ('debutant', 'intermediaire', 'avance')),
  duration_minutes integer,
  goal_tags text[] NOT NULL DEFAULT '{}',
  source_workout_template_id uuid NOT NULL
    REFERENCES public.workout_templates (id) ON DELETE RESTRICT,
  is_published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX catalog_session_templates_published_sort_idx
  ON public.catalog_session_templates (is_published, sort_order, slug)
  WHERE is_published = true;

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
  uid := (NULLIF(current_setting('request.jwt.claims', true), '')::json ->> 'x-hasura-user-id')::uuid;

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
        duration_seconds
      )
      VALUES (
        new_ex_id,
        src_set.set_index,
        src_set.weight_kg,
        src_set.reps,
        src_set.rest_seconds,
        src_set.set_type,
        src_set.duration_seconds
      );
    END LOOP;
  END LOOP;

  RETURN created_tpl;
END;
$$;

-- Optional seed when the catalogue service profile exists (see docs in PR).
-- Profile id: 11111111-1111-4111-8111-111111111111

DO $$
DECLARE
  catalog_user_id uuid := '11111111-1111-4111-8111-111111111111';
  tpl_full_body_id uuid := '22222222-2222-4222-8222-222222222201';
  tpl_upper_id uuid := '22222222-2222-4222-8222-222222222202';
  ex_squat uuid;
  ex_push_up uuid;
  ex_row uuid;
  ex_ohp uuid;
  ex_curl uuid;
  ex_dip uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = catalog_user_id) THEN
    RETURN;
  END IF;

  SELECT id INTO ex_squat FROM public.exercises
  WHERE is_public = true AND name = 'Squat (Dumbbell)' LIMIT 1;
  SELECT id INTO ex_push_up FROM public.exercises
  WHERE is_public = true AND name = 'Decline Push Up' LIMIT 1;
  SELECT id INTO ex_row FROM public.exercises
  WHERE is_public = true AND name = 'Bent Over Row (Dumbbell)' LIMIT 1;
  SELECT id INTO ex_ohp FROM public.exercises
  WHERE is_public = true AND name = 'Overhead Press (Dumbbell)' LIMIT 1;
  SELECT id INTO ex_curl FROM public.exercises
  WHERE is_public = true AND name = 'Bicep Curl (Dumbbell)' LIMIT 1;
  SELECT id INTO ex_dip FROM public.exercises
  WHERE is_public = true AND name = 'Triceps Dip' LIMIT 1;

  IF ex_squat IS NULL OR ex_push_up IS NULL OR ex_row IS NULL
     OR ex_ohp IS NULL OR ex_curl IS NULL OR ex_dip IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.workout_templates (
    id, user_id, name, default_rest_seconds, session_mode
  )
  VALUES (
    tpl_full_body_id,
    catalog_user_id,
    'Full body débutant — 30 min',
    90,
    'standard'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    name = EXCLUDED.name,
    default_rest_seconds = EXCLUDED.default_rest_seconds,
    session_mode = EXCLUDED.session_mode,
    updated_at = now();

  INSERT INTO public.workout_templates (
    id, user_id, name, default_rest_seconds, session_mode
  )
  VALUES (
    tpl_upper_id,
    catalog_user_id,
    'Haut du corps intermédiaire — 40 min',
    75,
    'standard'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    name = EXCLUDED.name,
    default_rest_seconds = EXCLUDED.default_rest_seconds,
    session_mode = EXCLUDED.session_mode,
    updated_at = now();

  DELETE FROM public.workout_template_exercises
  WHERE template_id IN (tpl_full_body_id, tpl_upper_id);

  INSERT INTO public.workout_template_exercises (template_id, exercise_id, sort_order)
  VALUES
    (tpl_full_body_id, ex_squat, 0),
    (tpl_full_body_id, ex_push_up, 1),
    (tpl_full_body_id, ex_row, 2),
    (tpl_upper_id, ex_ohp, 0),
    (tpl_upper_id, ex_row, 1),
    (tpl_upper_id, ex_curl, 2),
    (tpl_upper_id, ex_dip, 3);

  INSERT INTO public.catalog_session_templates (
    id,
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
  VALUES
    (
      '33333333-3333-4333-8333-333333333301',
      'full-body-debutant-30',
      'Full body débutant — 30 min',
      'Séance courte pour reprendre la musculation : squat, poussée et tirage au poids du corps ou haltères.',
      'debutant',
      30,
      ARRAY['full_body', 'prise_masse'],
      tpl_full_body_id,
      true,
      10
    ),
    (
      '33333333-3333-4333-8333-333333333302',
      'haut-du-corps-intermediaire-40',
      'Haut du corps intermédiaire — 40 min',
      'Épaules, dos et bras avec des exercices polyarticulaires puis d''isolation.',
      'intermediaire',
      40,
      ARRAY['prise_masse', 'full_body'],
      tpl_upper_id,
      true,
      20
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
    updated_at = now();
END;
$$;