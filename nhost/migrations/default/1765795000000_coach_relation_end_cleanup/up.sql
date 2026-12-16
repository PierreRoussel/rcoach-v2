-- Audit P0-02 : fin de relation coach ↔ athlète.
-- Règle produit : quand une relation active se termine (archivage par le coach,
-- « Quitter » côté athlète, suppression de la ligne ou du compte), les programmes
-- actifs assignés à cet athlète par ce coach passent en « completed ».
-- L'athlète conserve ses séances réalisées (table workouts, inchangée) ; le coach
-- garde son contenu mais n'a plus accès aux données de séance (permissions
-- filtrées sur status = active). Côté athlète, programmes et prescriptions de ce
-- coach ne sont plus visibles (permissions Hasura).

CREATE OR REPLACE FUNCTION public.coach_clients_on_relation_end()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status <> 'active' OR OLD.athlete_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status = 'active' THEN
    RETURN NEW;
  END IF;

  UPDATE public.programs
  SET status = 'completed'
  WHERE coach_id = OLD.coach_id
    AND athlete_id = OLD.athlete_id
    AND status = 'active';

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS coach_clients_relation_end ON public.coach_clients;

CREATE TRIGGER coach_clients_relation_end
AFTER UPDATE OF status OR DELETE ON public.coach_clients
FOR EACH ROW
EXECUTE FUNCTION public.coach_clients_on_relation_end();
