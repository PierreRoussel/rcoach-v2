-- Noms d'exercices sans jeton d'équipement + fusion des doublons ainsi révélés.
-- Généré par scripts/generate-exercise-name-cleanup.ts (ne pas éditer à la main :
-- corriger OVERRIDES dans le script puis régénérer).
--
-- « Bicep Curl (Dumbbell) » → « Bicep Curl », « Curl biceps avec haltères » → « Curl biceps ».
-- Deux fiches publiques qui désignent alors le même mouvement (« Deadlift » et
-- « Dumbbell Deadlift ») fusionnent : la plus riche (vidéo, consignes, descriptions)
-- est gardée, les lignes de séance / modèle / programme de l'autre la rejoignent en
-- gardant leur équipement, et exercise_merge_map garde la correspondance pour les
-- brouillons hors ligne. Seul le catalogue public est touché (fiches perso intactes).
-- Idempotente : une fois appliquée, plus aucun ancien nom ne correspond.

-- 0. Verrous d'emblée, dans l'ordre du trafic (lignes puis fiches) : pas d'interblocage
--    avec une écriture en cours. Moins d'une seconde de travail ; si une longue requête
--    tient un verrou, on échoue au bout de 5 s plutôt que de bloquer l'app derrière nous.
--    EXCLUSIVE laisse lire séances, modèles et programmes pendant la migration ; seuls
--    le catalogue et la correspondance (ALTER, clé étrangère retirée) sont fermés.
SET LOCAL lock_timeout = '5s';
LOCK TABLE
  public.program_sessions,
  public.workout_exercises,
  public.workout_template_exercises,
  public.program_exercises,
  public.coach_prescription_exercises,
  public.exercise_import_aliases,
  public.exercise_catalog_changes
IN EXCLUSIVE MODE;
LOCK TABLE
  public.exercise_merge_map,
  public.exercises
IN ACCESS EXCLUSIVE MODE;

-- 1. La correspondance doit survivre à la suppression de l'ancienne fiche
--    (l'ON DELETE CASCADE sur old_id effaçait la ligne à peine insérée).
ALTER TABLE public.exercise_merge_map
  DROP CONSTRAINT IF EXISTS exercise_merge_map_old_id_fkey;

-- old_wger_exercise_id : l'import wger ne doit pas recréer une fiche fusionnée.
ALTER TABLE public.exercise_merge_map
  ADD COLUMN IF NOT EXISTS old_equipment text,
  ADD COLUMN IF NOT EXISTS old_tracking_mode text,
  ADD COLUMN IF NOT EXISTS old_wger_exercise_id integer;

-- 2. Plan : ancien nom → nouveau nom, nom FR, équipement et suivi corrigés, fiche qui
--    l'absorbe, suivi à figer dans exercise_merge_map pour les brouillons hors ligne.
DROP TABLE IF EXISTS pg_temp._exercise_name_cleanup;
CREATE TEMP TABLE _exercise_name_cleanup (
  old_name text PRIMARY KEY,
  new_name text NOT NULL,
  new_name_fr text,
  equipment text,
  tracking_mode text,
  merge_into text,
  old_tracking text,
  muscle_group text
);

INSERT INTO _exercise_name_cleanup (old_name, new_name, new_name_fr, equipment, tracking_mode, merge_into, old_tracking, muscle_group) VALUES
-- @@CLEANUP_VALUES@@
;

-- Lignes en suivi `auto` dont l'affichage changerait (mode repris de la fiche gardée,
-- détection par le nouveau nom) : mode affiché jusqu'ici, par fiche et équipement de ligne.
DROP TABLE IF EXISTS pg_temp._exercise_tracking_freeze;
CREATE TEMP TABLE _exercise_tracking_freeze (
  old_name text,
  equipment text,
  kind text
);

INSERT INTO _exercise_tracking_freeze (old_name, equipment, kind) VALUES
-- @@TRACKING_FREEZE_VALUES@@
;
DELETE FROM _exercise_tracking_freeze WHERE old_name IS NULL;

-- 2b. Gel du suivi, avant tout déplacement de ligne.
UPDATE public.workout_exercises l
SET tracking_mode = f.kind
FROM _exercise_tracking_freeze f
JOIN public.exercises e ON e.name = f.old_name AND e.is_public
WHERE l.exercise_id = e.id
  AND (l.tracking_mode IS NULL OR l.tracking_mode = 'auto')
  AND COALESCE(l.equipment, '') = f.equipment;

UPDATE public.workout_template_exercises l
SET tracking_mode = f.kind
FROM _exercise_tracking_freeze f
JOIN public.exercises e ON e.name = f.old_name AND e.is_public
WHERE l.exercise_id = e.id
  AND (l.tracking_mode IS NULL OR l.tracking_mode = 'auto')
  AND COALESCE(l.equipment, '') = f.equipment;

UPDATE public.program_exercises l
SET tracking_mode = f.kind
FROM _exercise_tracking_freeze f
JOIN public.exercises e ON e.name = f.old_name AND e.is_public
WHERE l.exercise_id = e.id
  AND (l.tracking_mode IS NULL OR l.tracking_mode = 'auto')
  AND COALESCE(l.equipment, '') = f.equipment;

-- 2c. Contenu faux ou resté en espagnol. Chaque mise à jour vise une fiche par son id et
--     ne s'applique que si le texte fautif est encore là (jamais sur une fiche déjà reprise).
--     « Bent Over Row » décrivait un rowing à un bras à la poulie : elle reprend le texte de
--     « Bent Over Rowing (Barbell) », qu'elle absorbe à l'étape 3.
UPDATE public.exercises target
SET description_fr = source.description_fr,
    description_en = source.description_en,
    coaching_cues = source.coaching_cues
FROM public.exercises source
WHERE target.id = '674ef9e6-3cb7-4523-99f7-42835ce33317'
  AND source.id = '3f743c85-05af-43e2-a110-4093f91d300f'
  AND target.description_en = 'One arm bent over row on cable with a machine';

UPDATE public.exercises
SET description_fr = $txt$Un genou au sol face à une poulie haute, tirez la poignée d'un seul bras vers le flanc en serrant l'omoplate, puis remontez le bras en contrôlant.$txt$,
    description_en = $txt$Half-kneeling in front of a high pulley, pull the handle down to your side with one arm while squeezing the shoulder blade, then let the arm rise under control.$txt$,
    coaching_cues = coaching_cues
      || jsonb_build_object(
        'setup', $txt$Un genou au sol face à une poulie haute, poignée dans la main du côté du genou au sol, bras tendu.$txt$,
        'summary', $txt$Un genou au sol face à une poulie haute, tirez la poignée d'un seul bras vers le flanc en serrant l'omoplate, puis remontez le bras en contrôlant.$txt$,
        'execution', $txt$Tirez la poignée vers le flanc, coude le long du corps, puis laissez remonter le bras lentement.$txt$
      )
WHERE id = '11490a38-15db-4f56-b7ce-fd6db0283472'
  AND description_en LIKE '%knight''s stance%';

UPDATE public.exercises
SET secondary_muscle_groups = CASE
      WHEN 'shoulders' = ANY (secondary_muscle_groups) THEN secondary_muscle_groups
      ELSE array_append(secondary_muscle_groups, 'shoulders')
    END,
    coaching_cues = coaching_cues
      || jsonb_build_object(
        'setup', $txt$Face à une poulie haute, poignée dans une main, bras tendu, buste en appui légèrement incliné en arrière.$txt$,
        'execution', $txt$Tirez la poignée vers le haut de la poitrine en gardant le coude haut, serrez l'omoplate, puis revenez bras tendu.$txt$
      )
WHERE id = 'bef20c6a-ee15-4d35-bbe3-4b35a66202b7'
  AND coaching_cues ->> 'setup' LIKE '%avec une barre%';

UPDATE public.exercises
SET description_en = $txt$Machine row with a close-grip bar: pull toward your stomach while squeezing your shoulder blades.$txt$
WHERE id = 'c7a50be2-aa4a-430f-a35f-a7f9341971e8'
  AND description_en = 'Remo en máquina con barra en agarre estrecho';

UPDATE public.exercises
SET description_en = $txt$Machine or cable row with a close underhand grip: pull toward your stomach while squeezing your shoulder blades.$txt$
WHERE id = '3717c4c2-7d33-4034-8415-a718c9761e9d'
  AND description_en = 'Remo en máquina o polea con agarre cerrado supino';

UPDATE public.exercises
SET secondary_muscle_groups = array_append(COALESCE(secondary_muscle_groups, '{}'), 'glutes')
WHERE id = '069c4439-54b1-4250-b436-c832b7a83385'
  AND muscle_group = 'glutes'
  AND NOT ('glutes' = ANY (COALESCE(secondary_muscle_groups, '{}')));

-- 3. Fusions.
DO $$
DECLARE
  pair record;
  ref record;
BEGIN
  -- Les copies perso suivent leur base : le trigger exercises_fork_guard l'autorise ainsi.
  PERFORM set_config('rcoach.fork_review', 'on', true);

  FOR pair IN
    SELECT
      loser.id AS loser_id,
      survivor.id AS survivor_id,
      COALESCE(c.equipment, NULLIF(NULLIF(trim(loser.equipment), ''), 'other')) AS loser_equipment,
      NULLIF(loser.tracking_mode, 'auto') AS loser_tracking,
      c.old_tracking AS frozen_tracking,
      c.equipment AS override_equipment,
      loser.wger_exercise_id AS loser_wger
    FROM _exercise_name_cleanup c
    JOIN public.exercises loser ON loser.name = c.old_name AND loser.is_public
    JOIN public.exercises survivor ON survivor.name = c.merge_into AND survivor.is_public
    WHERE c.merge_into IS NOT NULL
      AND loser.id <> survivor.id
  LOOP
    INSERT INTO public.exercise_merge_map (old_id, new_id, old_equipment, old_tracking_mode, old_wger_exercise_id)
    VALUES (pair.loser_id, pair.survivor_id, pair.loser_equipment, pair.frozen_tracking, pair.loser_wger)
    ON CONFLICT (old_id) DO UPDATE SET
      new_id = EXCLUDED.new_id,
      old_equipment = EXCLUDED.old_equipment,
      old_tracking_mode = EXCLUDED.old_tracking_mode,
      old_wger_exercise_id = EXCLUDED.old_wger_exercise_id;

    -- Fusions antérieures vers la fiche absorbée : elles pointent désormais la survivante.
    UPDATE public.exercise_merge_map
    SET new_id = pair.survivor_id
    WHERE new_id = pair.loser_id;

    -- Lignes avec équipement / suivi : l'équipement de l'ancienne fiche est figé
    -- sur la ligne s'il n'y en avait pas de choisi (règle de mergedLineValues côté app).
    UPDATE public.workout_exercises
    SET exercise_id = pair.survivor_id,
        equipment = CASE WHEN equipment IS NULL OR trim(equipment) IN ('', 'other')
          THEN COALESCE(pair.loser_equipment, equipment) ELSE equipment END,
        tracking_mode = CASE WHEN tracking_mode IS NULL OR tracking_mode = 'auto'
          THEN COALESCE(pair.loser_tracking, tracking_mode) ELSE tracking_mode END
    WHERE exercise_id = pair.loser_id;

    UPDATE public.workout_template_exercises
    SET exercise_id = pair.survivor_id,
        equipment = CASE WHEN equipment IS NULL OR trim(equipment) IN ('', 'other')
          THEN COALESCE(pair.loser_equipment, equipment) ELSE equipment END,
        tracking_mode = CASE WHEN tracking_mode IS NULL OR tracking_mode = 'auto'
          THEN COALESCE(pair.loser_tracking, tracking_mode) ELSE tracking_mode END
    WHERE exercise_id = pair.loser_id;

    UPDATE public.program_exercises
    SET exercise_id = pair.survivor_id,
        equipment = CASE WHEN equipment IS NULL OR trim(equipment) IN ('', 'other')
          THEN COALESCE(pair.loser_equipment, equipment) ELSE equipment END,
        tracking_mode = CASE WHEN tracking_mode IS NULL OR tracking_mode = 'auto'
          THEN COALESCE(pair.loser_tracking, tracking_mode) ELSE tracking_mode END
    WHERE exercise_id = pair.loser_id;

    UPDATE public.exercise_import_aliases
    SET exercise_id = pair.survivor_id,
        equipment = COALESCE(equipment, pair.loser_equipment)
    WHERE exercise_id = pair.loser_id;

    -- Historique admin du catalogue : rattaché à la fiche gardée.
    UPDATE public.exercise_catalog_changes
    SET exercise_id = pair.survivor_id
    WHERE exercise_id = pair.loser_id;

    -- Copies perso : toutes suivent la fiche gardée. Laissées sur l'ancienne, la suppression
    -- les détacherait (ON DELETE SET NULL) et une copie en attente resterait sans base à relire.
    UPDATE public.exercises fork
    SET forked_from_id = pair.survivor_id
    WHERE fork.forked_from_id = pair.loser_id;

    -- Toute autre référence (coach_prescription_exercises, prescribed_exercise_id, futures tables).
    -- Pas d'EXCEPTION : une contrainte violée annule toute la migration.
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
      EXECUTE format('UPDATE %s SET %I = $1 WHERE %I = $2', ref.tbl, ref.col, ref.col)
        USING pair.survivor_id, pair.loser_id;
    END LOOP;

    -- La fiche gardée propose aussi les équipements de l'absorbée.
    UPDATE public.exercises survivor
    SET equipment_options = (
      SELECT COALESCE(array_agg(DISTINCT opt ORDER BY opt), ARRAY['other']::text[])
      FROM (
        SELECT unnest(survivor.equipment_options) AS opt
        UNION
        -- Équipement corrigé à la main : il remplace celui, erroné, de la fiche absorbée.
        SELECT unnest(CASE WHEN pair.override_equipment IS NOT NULL THEN ARRAY[pair.override_equipment]
          ELSE loser.equipment_options || COALESCE(NULLIF(trim(loser.equipment), ''), 'other') END)
      ) options
      WHERE opt = ANY (ARRAY['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'other'])
        AND (opt <> 'other' OR opt = survivor.equipment OR cardinality(survivor.equipment_options) = 0)
    )
    FROM public.exercises loser
    WHERE survivor.id = pair.survivor_id AND loser.id = pair.loser_id;

    UPDATE public.exercises SET wger_exercise_id = NULL WHERE id = pair.loser_id;
    UPDATE public.exercises
    SET wger_exercise_id = pair.loser_wger
    WHERE id = pair.survivor_id AND wger_exercise_id IS NULL AND pair.loser_wger IS NOT NULL;

    DELETE FROM public.exercises WHERE id = pair.loser_id;
  END LOOP;
END $$;

-- 4. Renommages (fiches gardées, fusionnées ou non).
UPDATE public.exercises e
SET name = c.new_name,
    name_fr = c.new_name_fr,
    equipment = COALESCE(c.equipment, e.equipment),
    tracking_mode = COALESCE(c.tracking_mode, e.tracking_mode),
    muscle_group = COALESCE(c.muscle_group, e.muscle_group),
    equipment_options = CASE
      WHEN c.equipment IS NULL OR c.equipment = ANY (e.equipment_options) THEN e.equipment_options
      ELSE array_append(array_remove(e.equipment_options, 'other'), c.equipment)
    END
FROM _exercise_name_cleanup c
WHERE e.is_public
  AND e.name = c.old_name
  AND c.merge_into IS NULL;

DROP TABLE pg_temp._exercise_name_cleanup;
DROP TABLE pg_temp._exercise_tracking_freeze;

-- 5. Anciennes versions de l'app (APK 1.2.9, onglet resté ouvert, file de synchro hors ligne) :
--    elles peuvent encore envoyer l'id d'une fiche fusionnée. Avant l'insertion, on le remplace
--    par celui de la fiche gardée (le BEFORE passe avant la vérification de clé étrangère),
--    avec l'équipement figé de l'ancienne fiche si la ligne n'en a pas.
CREATE OR REPLACE FUNCTION public.resolve_merged_exercise_id(p_exercise_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_id uuid := p_exercise_id;
  v_next uuid;
BEGIN
  IF p_exercise_id IS NULL THEN
    RETURN NULL;
  END IF;
  -- Chaînes A → B → C, garde anti-cycle (même borne que resolveMergeRoot côté app).
  FOR hop IN 1..16 LOOP
    SELECT new_id INTO v_next FROM public.exercise_merge_map WHERE old_id = v_id;
    EXIT WHEN v_next IS NULL OR v_next = p_exercise_id;
    v_id := v_next;
  END LOOP;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.remap_merged_exercise_refs()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_map public.exercise_merge_map%ROWTYPE;
BEGIN
  IF NEW.exercise_id IS NOT NULL THEN
    SELECT * INTO v_map FROM public.exercise_merge_map WHERE old_id = NEW.exercise_id;
    IF FOUND THEN
      NEW.exercise_id := public.resolve_merged_exercise_id(NEW.exercise_id);

      IF TG_TABLE_NAME IN ('workout_exercises', 'workout_template_exercises', 'program_exercises') THEN
        IF NEW.equipment IS NULL OR trim(NEW.equipment) IN ('', 'other') THEN
          NEW.equipment := COALESCE(v_map.old_equipment, NEW.equipment);
        END IF;
        IF NEW.tracking_mode IS NULL OR NEW.tracking_mode = 'auto' THEN
          NEW.tracking_mode := COALESCE(v_map.old_tracking_mode, NEW.tracking_mode);
        END IF;
      ELSIF TG_TABLE_NAME = 'exercise_import_aliases' THEN
        NEW.equipment := COALESCE(NEW.equipment, v_map.old_equipment);
      END IF;
    END IF;
  END IF;

  -- IF imbriqués : PL/pgSQL évalue toute la condition, et seule cette table a la colonne.
  IF TG_TABLE_NAME = 'workout_exercises' THEN
    IF NEW.prescribed_exercise_id IS NOT NULL THEN
      NEW.prescribed_exercise_id := public.resolve_merged_exercise_id(NEW.prescribed_exercise_id);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.workout_exercises;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id, prescribed_exercise_id ON public.workout_exercises
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.workout_template_exercises;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id ON public.workout_template_exercises
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.program_exercises;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id ON public.program_exercises
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.coach_prescription_exercises;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id ON public.coach_prescription_exercises
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.exercise_import_aliases;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF exercise_id ON public.exercise_import_aliases
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_exercise_refs();

-- 6. Séances programmées : leur copie figée du modèle (template_snapshot, sans clé
--    étrangère) garde l'id de la fiche. Sans remappage, le suivi coach compare l'exercice
--    réalisé (fiche gardée) à celui prescrit (fiche fusionnée) et le croit sauté.
CREATE OR REPLACE FUNCTION public.remap_merged_snapshot_exercises(p_snapshot jsonb)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_snapshot -> 'exercises') IS DISTINCT FROM 'array' THEN p_snapshot
    WHEN NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_snapshot -> 'exercises') AS x(item)
      JOIN public.exercise_merge_map m ON m.old_id::text = x.item ->> 'exerciseId'
    ) THEN p_snapshot
    ELSE jsonb_set(
      p_snapshot,
      '{exercises}',
      (
        -- Comme le remap côté app : équipement et suivi figés de l'ancienne fiche, posés
        -- seulement sur une clé présente et non choisie (null / '' / other, auto).
        SELECT jsonb_agg(
          CASE WHEN m.old_id IS NULL THEN t.item
            ELSE t.item
              || jsonb_build_object('exerciseId', public.resolve_merged_exercise_id(m.old_id)::text)
              || CASE
                   WHEN t.item ? 'equipment' AND m.old_equipment IS NOT NULL
                     AND COALESCE(t.item ->> 'equipment', '') IN ('', 'other')
                   THEN jsonb_build_object('equipment', m.old_equipment)
                   ELSE '{}'::jsonb
                 END
              || CASE
                   WHEN t.item ? 'trackingMode' AND m.old_tracking_mode IS NOT NULL
                     AND COALESCE(t.item ->> 'trackingMode', '') IN ('', 'auto')
                   THEN jsonb_build_object('trackingMode', m.old_tracking_mode)
                   ELSE '{}'::jsonb
                 END
          END
          ORDER BY t.ord
        )
        FROM jsonb_array_elements(p_snapshot -> 'exercises') WITH ORDINALITY AS t(item, ord)
        LEFT JOIN public.exercise_merge_map m ON m.old_id::text = t.item ->> 'exerciseId'
      )
    )
  END
$$;

CREATE OR REPLACE FUNCTION public.remap_merged_program_session_snapshot()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.template_snapshot := public.remap_merged_snapshot_exercises(NEW.template_snapshot);
  RETURN NEW;
END;
$$;

-- Contenu figé des séances réalisées : seul ce remappage (même mouvement, autre id)
-- passe, comme rcoach.fork_review pour exercises_fork_guard.
CREATE OR REPLACE FUNCTION public.program_sessions_protect_done()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Cascade depuis programs / profiles : déclenchée par un trigger RI (profondeur > 1).
  IF pg_trigger_depth() > 1 THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.workouts w WHERE w.program_session_id = OLD.id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'program_session_done: séance déjà réalisée, suppression impossible'
      USING ERRCODE = 'check_violation';
  END IF;

  IF current_setting('rcoach.exercise_merge_remap', true) = 'on'
     AND NEW.workout_template_id IS NOT DISTINCT FROM OLD.workout_template_id
     AND NEW.template_snapshot IS NOT DISTINCT FROM public.remap_merged_snapshot_exercises(OLD.template_snapshot) THEN
    RETURN NEW;
  END IF;

  IF NEW.workout_template_id IS DISTINCT FROM OLD.workout_template_id
     OR NEW.template_snapshot IS DISTINCT FROM OLD.template_snapshot THEN
    RAISE EXCEPTION 'program_session_done: séance déjà réalisée, contenu non modifiable'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$function$;

SELECT set_config('rcoach.exercise_merge_remap', 'on', true);
UPDATE public.program_sessions
SET template_snapshot = public.remap_merged_snapshot_exercises(template_snapshot)
WHERE template_snapshot IS DISTINCT FROM public.remap_merged_snapshot_exercises(template_snapshot);
SELECT set_config('rcoach.exercise_merge_remap', 'off', true);

DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.program_sessions;
CREATE TRIGGER remap_merged_exercise_refs
  BEFORE INSERT OR UPDATE OF template_snapshot ON public.program_sessions
  FOR EACH ROW EXECUTE FUNCTION public.remap_merged_program_session_snapshot();
