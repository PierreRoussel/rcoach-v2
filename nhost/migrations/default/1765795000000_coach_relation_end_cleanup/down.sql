DROP TRIGGER IF EXISTS coach_clients_relation_end ON public.coach_clients;
DROP FUNCTION IF EXISTS public.coach_clients_on_relation_end();
-- Les programmes passés en « completed » par le trigger ne sont pas rétablis
-- (impossible de distinguer une clôture manuelle d'une clôture automatique).
