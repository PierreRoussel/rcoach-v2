-- Entonnoir d'arrivée (première ouverture → première séance) : compteurs quotidiens agrégés.
-- Aucun identifiant d'utilisateur, d'appareil ou d'adresse IP n'est enregistré.
CREATE TABLE IF NOT EXISTS public.app_funnel_daily (
  day date NOT NULL,
  platform text NOT NULL CHECK (platform IN ('android', 'web')),
  step text NOT NULL CHECK (step IN (
    'first_open', 'auth_started', 'signed_in', 'onboarding_completed',
    'workout_started', 'workout_completed', 'meal_logged'
  )),
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (day, platform, step)
);

CREATE OR REPLACE FUNCTION public.increment_app_funnel(
  p_platform text,
  p_step text
) RETURNS SETOF public.app_funnel_daily
LANGUAGE sql VOLATILE AS $$
  INSERT INTO public.app_funnel_daily AS f (day, platform, step, count)
  VALUES ((now() AT TIME ZONE 'Europe/Paris')::date, p_platform, p_step, 1)
  ON CONFLICT (day, platform, step) DO UPDATE SET count = f.count + 1
  RETURNING f.*;
$$;

REVOKE ALL ON FUNCTION public.increment_app_funnel(text, text) FROM PUBLIC;
