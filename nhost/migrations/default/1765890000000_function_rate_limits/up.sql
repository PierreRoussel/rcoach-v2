-- P2-15 : rate limit partagé entre instances des fonctions Nhost (remplace le
-- compteur en mémoire par isolat). Fenêtre fixe par clé ; incrément atomique
-- (INSERT ... ON CONFLICT). Les clés ne contiennent jamais de jeton brut
-- (empreinte SHA-256 côté fonction). Aucune permission de rôle : admin seul.
CREATE TABLE IF NOT EXISTS public.function_rate_limits (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0)
);

CREATE INDEX IF NOT EXISTS function_rate_limits_window_start_idx
  ON public.function_rate_limits (window_start);

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key text,
  p_window_seconds integer
) RETURNS SETOF public.function_rate_limits
LANGUAGE plpgsql VOLATILE AS $$
BEGIN
  -- Ménage occasionnel des fenêtres expirées depuis plus d'un jour.
  IF random() < 0.01 THEN
    DELETE FROM public.function_rate_limits WHERE window_start < now() - interval '1 day';
  END IF;

  RETURN QUERY
    INSERT INTO public.function_rate_limits AS r (key, window_start, count)
    VALUES (p_key, now(), 1)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN r.window_start <= now() - make_interval(secs => p_window_seconds) THEN 1
        ELSE r.count + 1
      END,
      window_start = CASE
        WHEN r.window_start <= now() - make_interval(secs => p_window_seconds) THEN now()
        ELSE r.window_start
      END
    RETURNING r.*;
END;
$$;
