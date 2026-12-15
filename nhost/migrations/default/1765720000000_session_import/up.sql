-- Import de séance (photo / texte / Excel) — lot 1 + 2 + 4.
-- 1. Champs de prescription manquants pour ne rien perdre d'un programme de coach.
-- 2. session_imports : métadonnées d'usage (quota + métriques), jamais le contenu source.
-- 3. exercise_import_aliases : correspondances validées par l'utilisateur (apprentissage).

ALTER TABLE public.workout_template_exercises
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.workout_template_sets
  ADD COLUMN IF NOT EXISTS reps_max INTEGER,
  ADD COLUMN IF NOT EXISTS tempo TEXT,
  ADD COLUMN IF NOT EXISTS target_percent_1rm NUMERIC(4, 1),
  ADD COLUMN IF NOT EXISTS is_amrap BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS distance_m INTEGER;

ALTER TABLE public.workout_template_sets
  DROP CONSTRAINT IF EXISTS workout_template_sets_tempo_format,
  ADD CONSTRAINT workout_template_sets_tempo_format
    CHECK (tempo IS NULL OR tempo ~ '^[0-9X]{4}$'),
  DROP CONSTRAINT IF EXISTS workout_template_sets_reps_max_range,
  ADD CONSTRAINT workout_template_sets_reps_max_range
    CHECK (reps_max IS NULL OR (reps_max >= 1 AND reps_max <= 999)),
  DROP CONSTRAINT IF EXISTS workout_template_sets_percent_1rm_range,
  ADD CONSTRAINT workout_template_sets_percent_1rm_range
    CHECK (target_percent_1rm IS NULL OR (target_percent_1rm >= 20 AND target_percent_1rm <= 110)),
  DROP CONSTRAINT IF EXISTS workout_template_sets_distance_range,
  ADD CONSTRAINT workout_template_sets_distance_range
    CHECK (distance_m IS NULL OR (distance_m >= 1 AND distance_m <= 100000));

CREATE TABLE IF NOT EXISTS public.session_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('image', 'text', 'table')),
  model TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  latency_ms INTEGER,
  status TEXT NOT NULL CHECK (status IN ('success', 'empty', 'invalid', 'error')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS session_imports_user_created_idx
  ON public.session_imports (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.exercise_import_aliases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  alias_normalized TEXT NOT NULL CHECK (char_length(alias_normalized) BETWEEN 1 AND 120),
  exercise_id UUID NOT NULL REFERENCES public.exercises (id) ON DELETE CASCADE,
  equipment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT exercise_import_aliases_user_alias_key UNIQUE (user_id, alias_normalized)
);

-- Copie de modèle (catalogue, admin) : propage les nouveaux champs.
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
      tracking_mode,
      notes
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
      src_ex.tracking_mode,
      src_ex.notes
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
      target_rpe,
      reps_max,
      tempo,
      target_percent_1rm,
      is_amrap,
      distance_m
    )
    SELECT
      new_ex_id,
      s.set_index,
      s.weight_kg,
      s.reps,
      s.rest_seconds,
      s.set_type,
      s.duration_seconds,
      s.target_rpe,
      s.reps_max,
      s.tempo,
      s.target_percent_1rm,
      s.is_amrap,
      s.distance_m
    FROM public.workout_template_sets AS s
    WHERE s.template_exercise_id = src_ex.id
    ORDER BY s.set_index ASC;
  END LOOP;

  RETURN created_tpl;
END;
$$;

