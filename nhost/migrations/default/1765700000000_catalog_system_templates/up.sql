-- Official catalogue without a service account: source templates are system-owned
-- (workout_templates.user_id IS NULL). They stay invisible to users except through
-- published catalog_session_templates (see Hasura select permissions), cannot be
-- edited/deleted by users (update/delete filter user_id = X-Hasura-User-Id) and are
-- copied into the user's own templates by import_catalog_template.
-- The 1744960000000 seed required a service profile that never existed: catalogue was empty.

ALTER TABLE public.workout_templates
  ALTER COLUMN user_id DROP NOT NULL;

COMMENT ON COLUMN public.workout_templates.user_id IS
  'Owner. NULL = system template (official catalogue source, catalog_session_templates).';

DO $$
DECLARE
  tpl_full_body_id uuid := '22222222-2222-4222-8222-222222222201';
  tpl_upper_id uuid := '22222222-2222-4222-8222-222222222202';
  ex_squat uuid;
  ex_push_up uuid;
  ex_row uuid;
  ex_shoulder_press uuid;
  ex_curl uuid;
  ex_dip uuid;
  line record;
  new_line_id uuid;
BEGIN
  SELECT id INTO ex_squat FROM public.exercises
  WHERE is_public = true AND created_by IS NULL AND name = 'Squat' ORDER BY id LIMIT 1;
  SELECT id INTO ex_push_up FROM public.exercises
  WHERE is_public = true AND created_by IS NULL AND name = 'Push Up' ORDER BY id LIMIT 1;
  SELECT id INTO ex_row FROM public.exercises
  WHERE is_public = true AND created_by IS NULL AND name = 'Bent Over Row' ORDER BY id LIMIT 1;
  SELECT id INTO ex_shoulder_press FROM public.exercises
  WHERE is_public = true AND created_by IS NULL
    AND name = 'Shoulder Press, Dumbbells (Dumbbell)' ORDER BY id LIMIT 1;
  SELECT id INTO ex_curl FROM public.exercises
  WHERE is_public = true AND created_by IS NULL AND name = 'Dumbbell Curl' ORDER BY id LIMIT 1;
  SELECT id INTO ex_dip FROM public.exercises
  WHERE is_public = true AND created_by IS NULL AND name = 'Triceps Dip' ORDER BY id LIMIT 1;

  IF ex_squat IS NULL OR ex_push_up IS NULL OR ex_row IS NULL
     OR ex_shoulder_press IS NULL OR ex_curl IS NULL OR ex_dip IS NULL THEN
    -- Fresh/local databases without the public exercise library: nothing to seed.
    RAISE WARNING 'catalog seed skipped: public exercises missing';
    RETURN;
  END IF;

  INSERT INTO public.workout_templates (id, user_id, name, default_rest_seconds, session_mode)
  VALUES
    (tpl_full_body_id, NULL, 'Full body débutant — 30 min', 90, 'circuit'),
    (tpl_upper_id, NULL, 'Haut du corps intermédiaire — 40 min', 75, 'circuit')
  ON CONFLICT (id) DO UPDATE
  SET
    user_id = NULL,
    name = EXCLUDED.name,
    default_rest_seconds = EXCLUDED.default_rest_seconds,
    session_mode = EXCLUDED.session_mode,
    updated_at = now();

  DELETE FROM public.workout_template_exercises
  WHERE template_id IN (tpl_full_body_id, tpl_upper_id);

  -- Charges laissées vides : l'utilisateur les règle après import.
  FOR line IN
    SELECT *
    FROM (
      VALUES
        (tpl_full_body_id, ex_squat, 0, 'dumbbell', 3, 12, 90),
        (tpl_full_body_id, ex_push_up, 1, 'bodyweight', 3, 10, 90),
        (tpl_full_body_id, ex_row, 2, 'dumbbell', 3, 12, 90),
        (tpl_upper_id, ex_shoulder_press, 0, 'dumbbell', 4, 10, 75),
        (tpl_upper_id, ex_row, 1, 'dumbbell', 4, 10, 75),
        (tpl_upper_id, ex_curl, 2, 'dumbbell', 3, 12, 75),
        (tpl_upper_id, ex_dip, 3, 'bodyweight', 3, 10, 75)
    ) AS v(template_id, exercise_id, sort_order, equipment, set_count, reps, rest_seconds)
  LOOP
    INSERT INTO public.workout_template_exercises (
      template_id, exercise_id, sort_order, equipment, default_rest_seconds, target_reps
    )
    VALUES (
      line.template_id, line.exercise_id, line.sort_order, line.equipment,
      line.rest_seconds, line.reps
    )
    RETURNING id INTO new_line_id;

    INSERT INTO public.workout_template_sets (
      template_exercise_id, set_index, weight_kg, reps, rest_seconds, set_type
    )
    SELECT new_line_id, s, NULL, line.reps, line.rest_seconds, 'normal'
    FROM generate_series(0, line.set_count - 1) AS s;
  END LOOP;

  INSERT INTO public.catalog_session_templates (
    id, slug, title_fr, description_fr, level, duration_minutes, goal_tags,
    source_workout_template_id, is_published, sort_order
  )
  VALUES
    (
      '33333333-3333-4333-8333-333333333301',
      'full-body-debutant-30',
      'Full body débutant — 30 min',
      'Séance courte pour reprendre la musculation : squat, pompes et rowing aux haltères.',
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
