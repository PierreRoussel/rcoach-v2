-- Irréversible pour les données : les fiches fusionnées sont supprimées (leurs lignes
-- de séance, modèle et programme ont rejoint la fiche gardée) et les anciens noms ne
-- sont pas conservés. exercise_merge_map garde la trace old_id → new_id.
--
-- On ne remet pas la clé étrangère sur exercise_merge_map.old_id : les anciens id
-- n'existent plus. Les colonnes figées restent (l'app sait s'en passer, mais les
-- supprimer effacerait l'équipement des brouillons hors ligne encore à remapper).
-- Seule la redirection serveur des anciens id se retire.
DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.workout_exercises;
DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.workout_template_exercises;
DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.program_exercises;
DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.coach_prescription_exercises;
DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.exercise_import_aliases;
DROP TRIGGER IF EXISTS remap_merged_exercise_refs ON public.program_sessions;
DROP FUNCTION IF EXISTS public.remap_merged_exercise_refs();
DROP FUNCTION IF EXISTS public.remap_merged_program_session_snapshot();
DROP FUNCTION IF EXISTS public.remap_merged_snapshot_exercises(jsonb);
DROP FUNCTION IF EXISTS public.resolve_merged_exercise_id(uuid);

-- Protection des séances réalisées : version d'avant (sans le remappage autorisé).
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

  IF NEW.workout_template_id IS DISTINCT FROM OLD.workout_template_id
     OR NEW.template_snapshot IS DISTINCT FROM OLD.template_snapshot THEN
    RAISE EXCEPTION 'program_session_done: séance déjà réalisée, contenu non modifiable'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$function$;
