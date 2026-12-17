-- Exercices créés / modifiés par un coach ou un athlète : description et illustration
-- personnalisées. Bucket dédié (upload par tout utilisateur connecté), et ces deux champs
-- suivent désormais les copies locales (diff, validation admin, journal).

INSERT INTO storage.buckets (id, max_upload_file_size, cache_control)
VALUES ('exercise-illustrations', 5242880, 'public, max-age=604800')
ON CONFLICT (id) DO UPDATE
SET
  max_upload_file_size = EXCLUDED.max_upload_file_size,
  cache_control = EXCLUDED.cache_control;

CREATE OR REPLACE FUNCTION public.exercises_fork_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.forked_from_id IS NULL THEN
      NEW.fork_status := NULL;
    ELSE
      IF NOT EXISTS (
        SELECT 1 FROM public.exercises b
        WHERE b.id = NEW.forked_from_id AND b.is_public
      ) THEN
        RAISE EXCEPTION 'fork_base_not_public';
      END IF;
      NEW.fork_status := 'pending';
      NEW.is_public := false;
    END IF;
    RETURN NEW;
  END IF;

  IF current_setting('rcoach.fork_review', true) = 'on' THEN
    RETURN NEW;
  END IF;

  -- Seule mise à NULL autorisée : suppression de l'exercice de base (ON DELETE SET NULL).
  IF NEW.forked_from_id IS NOT NULL THEN
    NEW.forked_from_id := OLD.forked_from_id;
  END IF;
  NEW.fork_status := OLD.fork_status;
  NEW.fork_reviewed_at := OLD.fork_reviewed_at;

  IF OLD.forked_from_id IS NOT NULL THEN
    -- Une copie reste privée ; son équipement par défaut reste dans ses options.
    NEW.is_public := false;
    IF NEW.equipment IS NOT NULL AND NOT (NEW.equipment = ANY (NEW.equipment_options)) THEN
      NEW.equipment_options := array_append(NEW.equipment_options, NEW.equipment);
    END IF;
  END IF;

  IF OLD.forked_from_id IS NOT NULL AND OLD.fork_status = 'rejected' AND (
    NEW.name IS DISTINCT FROM OLD.name
    OR NEW.name_fr IS DISTINCT FROM OLD.name_fr
    OR NEW.muscle_group IS DISTINCT FROM OLD.muscle_group
    OR NEW.secondary_muscle_groups IS DISTINCT FROM OLD.secondary_muscle_groups
    OR NEW.equipment IS DISTINCT FROM OLD.equipment
    OR NEW.tracking_mode IS DISTINCT FROM OLD.tracking_mode
    OR NEW.description_fr IS DISTINCT FROM OLD.description_fr
    OR NEW.demo_poster_file_id IS DISTINCT FROM OLD.demo_poster_file_id
  ) THEN
    NEW.fork_status := 'pending';
    NEW.fork_reviewed_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public._exercise_catalog_snapshot(e public.exercises)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_build_object(
    'name', e.name,
    'name_fr', e.name_fr,
    'muscle_group', e.muscle_group,
    'secondary_muscle_groups', to_jsonb(e.secondary_muscle_groups),
    'equipment', e.equipment,
    'tracking_mode', e.tracking_mode,
    'description_fr', e.description_fr,
    'demo_poster_file_id', e.demo_poster_file_id
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_approve_exercise_fork(p_fork_id uuid)
RETURNS public.exercises
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  fork public.exercises;
  base public.exercises;
  updated public.exercises;
  ref record;
BEGIN
  IF public.request_hasura_user_id() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT public.is_request_admin() THEN
    RAISE EXCEPTION 'admin_only';
  END IF;

  SELECT * INTO fork FROM public.exercises WHERE id = p_fork_id FOR UPDATE;
  IF fork.id IS NULL OR fork.forked_from_id IS NULL THEN
    RAISE EXCEPTION 'exercise_fork_not_found';
  END IF;
  IF fork.fork_status = 'approved' THEN
    RAISE EXCEPTION 'exercise_fork_already_merged';
  END IF;

  SELECT * INTO base FROM public.exercises WHERE id = fork.forked_from_id FOR UPDATE;

  PERFORM set_config('rcoach.fork_review', 'on', true);

  -- equipment_options doit contenir l'équipement par défaut.
  UPDATE public.exercises
  SET
    name = fork.name,
    name_fr = fork.name_fr,
    muscle_group = fork.muscle_group,
    secondary_muscle_groups = fork.secondary_muscle_groups,
    equipment = fork.equipment,
    tracking_mode = fork.tracking_mode,
    description_fr = fork.description_fr,
    demo_poster_file_id = fork.demo_poster_file_id,
    -- La description validée prime sur le résumé des consignes générées.
    coaching_cues = CASE
      WHEN fork.description_fr IS DISTINCT FROM base.description_fr
        AND jsonb_typeof(base.coaching_cues) = 'object'
        THEN jsonb_set(base.coaching_cues, '{summary}', to_jsonb(fork.description_fr))
      ELSE base.coaching_cues
    END,
    equipment_options = CASE
      WHEN fork.equipment IS NULL OR fork.equipment = ANY (base.equipment_options)
        THEN base.equipment_options
      ELSE array_append(base.equipment_options, fork.equipment)
    END
  WHERE id = base.id
  RETURNING * INTO updated;

  INSERT INTO public.exercise_catalog_changes
    (exercise_id, fork_id, proposed_by, approved_by, before, after)
  VALUES (
    base.id, fork.id, fork.created_by, public.request_hasura_user_id(),
    public._exercise_catalog_snapshot(base), public._exercise_catalog_snapshot(updated)
  );

  -- Rebascule toutes les références de la copie vers l'exercice de base.
  FOR ref IN
    SELECT c.conrelid::regclass AS tbl, a.attname AS col
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f'
      AND c.confrelid = 'public.exercises'::regclass
      AND array_length(c.conkey, 1) = 1
      AND c.conrelid NOT IN (
        'public.exercises'::regclass,
        'public.exercise_merge_map'::regclass,
        'public.exercise_catalog_changes'::regclass
      )
  LOOP
    BEGIN
      EXECUTE format('UPDATE %s SET %I = $1 WHERE %I = $2', ref.tbl, ref.col, ref.col)
        USING base.id, fork.id;
    EXCEPTION WHEN unique_violation THEN
      -- Ligne déjà présente pour la base : on garde la base, la copie reste référencée.
      NULL;
    END;
  END LOOP;

  INSERT INTO public.exercise_merge_map (old_id, new_id)
  VALUES (fork.id, base.id)
  ON CONFLICT (old_id) DO UPDATE SET new_id = EXCLUDED.new_id;

  UPDATE public.exercises
  SET fork_status = 'approved', fork_reviewed_at = now()
  WHERE id = fork.id;

  RETURN updated;
END;
$$;
