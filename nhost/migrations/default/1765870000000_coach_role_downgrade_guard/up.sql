-- P2-05 : repasser de coach (ou both) à athlète est refusé tant que des clients
-- sont actifs : le coach doit d'abord archiver ses clients (les programmes actifs
-- passent alors en « completed » via coach_clients_relation_end).
CREATE OR REPLACE FUNCTION public.profiles_guard_coach_downgrade()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.role IN ('coach', 'both') AND NEW.role = 'athlete'
     AND EXISTS (
       SELECT 1 FROM public.coach_clients
       WHERE coach_id = NEW.id AND status = 'active'
     ) THEN
    RAISE EXCEPTION 'coach_has_active_clients: archivez vos clients actifs avant de quitter l''espace coach'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_guard_coach_downgrade ON public.profiles;
CREATE TRIGGER profiles_guard_coach_downgrade
BEFORE UPDATE OF role ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.profiles_guard_coach_downgrade();
