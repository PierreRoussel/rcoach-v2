-- P1-06 / P2-15 : réservation atomique des quotas IA.
-- Un verrou consultatif par (utilisateur, fonctionnalité) sérialise le comptage et
-- l'insertion : deux requêtes concurrentes au dernier crédit -> une seule réserve.

ALTER TABLE public.session_imports
  DROP CONSTRAINT IF EXISTS session_imports_status_check;
ALTER TABLE public.session_imports
  ADD CONSTRAINT session_imports_status_check
    CHECK (status IN ('pending', 'success', 'empty', 'invalid', 'error'));

-- Réserve un import IA : compte les succès (et réservations récentes en cours,
-- < 15 min) depuis p_since, insère une ligne « pending » si le quota le permet.
-- Ne renvoie aucune ligne si le quota est atteint.
CREATE OR REPLACE FUNCTION public.reserve_session_import(
  p_user_id uuid,
  p_source text,
  p_since timestamptz,
  p_limit integer
) RETURNS SETOF public.session_imports
LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  v_used integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('session_import:' || p_user_id::text));
  SELECT count(*) INTO v_used
  FROM public.session_imports
  WHERE user_id = p_user_id
    AND (p_since IS NULL OR created_at >= p_since)
    AND (status = 'success' OR (status = 'pending' AND created_at > now() - interval '15 minutes'));
  IF v_used >= p_limit THEN
    RETURN;
  END IF;
  RETURN QUERY
    INSERT INTO public.session_imports (user_id, source, status)
    VALUES (p_user_id, p_source, 'pending')
    RETURNING *;
END;
$$;

-- Même principe pour ai_usage_events (analyse de repas : 3/jour).
-- La ligne insérée compte immédiatement ; la fonction appelante la supprime si
-- l'analyse échoue (le quota ne décompte que les réponses valides).
CREATE OR REPLACE FUNCTION public.reserve_ai_usage_event(
  p_user_id uuid,
  p_feature text,
  p_since timestamptz,
  p_limit integer
) RETURNS SETOF public.ai_usage_events
LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  v_used integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('ai_usage:' || p_feature || ':' || p_user_id::text));
  SELECT count(*) INTO v_used
  FROM public.ai_usage_events
  WHERE user_id = p_user_id AND feature = p_feature AND created_at >= p_since;
  IF v_used >= p_limit THEN
    RETURN;
  END IF;
  RETURN QUERY
    INSERT INTO public.ai_usage_events (user_id, feature)
    VALUES (p_user_id, p_feature)
    RETURNING *;
END;
$$;
