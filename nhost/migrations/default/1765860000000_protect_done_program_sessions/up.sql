-- P1-13 : une séance de programme déjà réalisée (référencée par workouts.program_session_id)
-- ne peut plus être supprimée ni voir son contenu (modèle / snapshot) modifié :
-- l'historique et l'analytics restent cohérents. Les suppressions en cascade
-- (programme supprimé, compte supprimé) restent permises.
CREATE OR REPLACE FUNCTION public.program_sessions_protect_done()
RETURNS trigger
LANGUAGE plpgsql
AS $$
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
$$;

DROP TRIGGER IF EXISTS program_sessions_protect_done ON public.program_sessions;
CREATE TRIGGER program_sessions_protect_done
BEFORE UPDATE OR DELETE ON public.program_sessions
FOR EACH ROW
EXECUTE FUNCTION public.program_sessions_protect_done();
