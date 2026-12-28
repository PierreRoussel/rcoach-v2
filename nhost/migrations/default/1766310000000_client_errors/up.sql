-- Erreurs non gérées de l'app (web et Android), regroupées par empreinte.
-- Textes déjà nettoyés par la fonction `client-error` : aucun identifiant d'utilisateur
-- ou d'appareil, aucune adresse IP, aucune donnée de santé.
CREATE TABLE IF NOT EXISTS public.client_errors (
  fingerprint text PRIMARY KEY CHECK (char_length(fingerprint) = 32),
  platform text NOT NULL CHECK (platform IN ('android', 'web')),
  source text NOT NULL CHECK (source IN ('window', 'promise', 'route')),
  message text NOT NULL CHECK (char_length(message) <= 300),
  stack text NOT NULL DEFAULT '' CHECK (char_length(stack) <= 1500),
  route text NOT NULL DEFAULT '' CHECK (char_length(route) <= 120),
  app_version text NOT NULL DEFAULT '' CHECK (char_length(app_version) <= 32),
  count integer NOT NULL DEFAULT 1 CHECK (count > 0),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

-- Purge (30 jours sans nouvelle occurrence) et plafond (500 erreurs distinctes) appliqués
-- à chaque enregistrement : pas de tâche planifiée.
CREATE OR REPLACE FUNCTION public.record_client_error(
  p_fingerprint text,
  p_platform text,
  p_source text,
  p_message text,
  p_stack text,
  p_route text,
  p_app_version text
) RETURNS SETOF public.client_errors
LANGUAGE plpgsql VOLATILE AS $$
BEGIN
  DELETE FROM public.client_errors AS e
  WHERE e.last_seen_at < now() - interval '30 days';

  DELETE FROM public.client_errors AS e
  WHERE e.fingerprint <> p_fingerprint
    AND e.fingerprint IN (
      SELECT o.fingerprint FROM public.client_errors AS o
      WHERE o.fingerprint <> p_fingerprint
      ORDER BY o.last_seen_at DESC, o.fingerprint
      OFFSET 499
    );

  RETURN QUERY
  INSERT INTO public.client_errors AS e
    (fingerprint, platform, source, message, stack, route, app_version)
  VALUES
    (p_fingerprint, p_platform, p_source, p_message, p_stack, p_route, p_app_version)
  ON CONFLICT (fingerprint) DO UPDATE SET
    count = e.count + 1,
    source = EXCLUDED.source,
    stack = EXCLUDED.stack,
    route = EXCLUDED.route,
    app_version = EXCLUDED.app_version,
    last_seen_at = now()
  RETURNING e.*;
END;
$$;

REVOKE ALL ON FUNCTION public.record_client_error(text, text, text, text, text, text, text) FROM PUBLIC;
