-- P1-11 : suppression de compte et relations coach (comportement défini).
--
-- Suppression d'un ATHLÈTE (profiles -> cascade) :
--   * coach_clients (athlete_id)        : ON DELETE CASCADE (la relation disparaît)
--   * programs.athlete_id               : ON DELETE SET NULL (le coach garde son programme)
--     + ce trigger : un programme actif qui perd son athlète passe en « completed »
--       (le trigger de fin de relation ne le retrouve plus si SET NULL passe avant).
--   * coach_prescriptions.athlete_id    : ON DELETE SET NULL (contenu du coach conservé)
--   * workouts de l'athlète             : supprimés avec son compte (données personnelles)
--
-- Suppression d'un COACH :
--   * coach_clients / programs / coach_prescriptions (coach_id) : ON DELETE CASCADE
--   * workouts.program_session_id / coach_prescription_id de ses athlètes : SET NULL
--     (l'athlète conserve toutes ses séances réalisées)

CREATE OR REPLACE FUNCTION public.programs_on_athlete_detached()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.athlete_id IS NOT NULL AND NEW.athlete_id IS NULL AND NEW.status = 'active' THEN
    NEW.status := 'completed';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS programs_athlete_detached ON public.programs;

CREATE TRIGGER programs_athlete_detached
BEFORE UPDATE OF athlete_id ON public.programs
FOR EACH ROW
EXECUTE FUNCTION public.programs_on_athlete_detached();
