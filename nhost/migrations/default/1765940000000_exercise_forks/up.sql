-- Exercices « forkés » : un utilisateur (coach ou athlète) qui modifie un exercice
-- public obtient une copie locale liée à l'original (forked_from_id). L'admin voit
-- les copies qui divergent et peut valider : l'exercice de base est mis à jour pour
-- tout le monde, les références à la copie sont rebasculées sur l'original et la
-- copie est marquée fusionnée. Chaque validation est journalisée (avant / après)
-- dans exercise_catalog_changes pour pouvoir la rejouer dans une migration.

ALTER TABLE public.exercises
  ADD COLUMN IF NOT EXISTS forked_from_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fork_status TEXT,
  ADD COLUMN IF NOT EXISTS fork_reviewed_at TIMESTAMPTZ;

ALTER TABLE public.exercises
  ADD CONSTRAINT exercises_fork_status_valid
  CHECK (fork_status IS NULL OR fork_status IN ('pending', 'approved', 'rejected'));

-- Une seule copie active par utilisateur et par exercice de base.
CREATE UNIQUE INDEX IF NOT EXISTS exercises_one_active_fork_per_user
  ON public.exercises (created_by, forked_from_id)
  WHERE forked_from_id IS NOT NULL AND fork_status <> 'approved';

CREATE INDEX IF NOT EXISTS exercises_fork_status_idx
  ON public.exercises (fork_status)
  WHERE fork_status IS NOT NULL;

-- À l'insertion : une copie doit pointer vers un exercice public et démarre « pending ».
-- À la modification par l'utilisateur : une copie refusée repasse « pending ».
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
  ) THEN
    NEW.fork_status := 'pending';
    NEW.fork_reviewed_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS exercises_fork_guard ON public.exercises;
CREATE TRIGGER exercises_fork_guard
  BEFORE INSERT OR UPDATE ON public.exercises
  FOR EACH ROW EXECUTE FUNCTION public.exercises_fork_guard();

-- Journal des changements validés (rejouable en migration).
CREATE TABLE IF NOT EXISTS public.exercise_catalog_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exercise_id UUID NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  fork_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
  proposed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  before JSONB NOT NULL,
  after JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS exercise_catalog_changes_created_idx
  ON public.exercise_catalog_changes (created_at DESC);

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
    'tracking_mode', e.tracking_mode
  );
$$;

-- Validation admin : la copie devient la version par défaut.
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

CREATE OR REPLACE FUNCTION public.admin_reject_exercise_fork(p_fork_id uuid)
RETURNS public.exercises
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated public.exercises;
BEGIN
  IF public.request_hasura_user_id() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF NOT public.is_request_admin() THEN
    RAISE EXCEPTION 'admin_only';
  END IF;

  PERFORM set_config('rcoach.fork_review', 'on', true);

  UPDATE public.exercises
  SET fork_status = 'rejected', fork_reviewed_at = now()
  WHERE id = p_fork_id AND forked_from_id IS NOT NULL AND fork_status = 'pending'
  RETURNING * INTO updated;

  IF updated.id IS NULL THEN
    RAISE EXCEPTION 'exercise_fork_not_found';
  END IF;

  RETURN updated;
END;
$$;
