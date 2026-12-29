-- Suivi de tous les sports (course, WOD, cours, match, libre). Table à part, une ligne au plus par
-- séance : `workouts` est lisible par les amis et le coach, cette table ne l'est que par l'athlète.
-- Additif : les anciennes apps ignorent la table et voient une séance sans exercice, cas déjà géré.
CREATE TABLE IF NOT EXISTS public.workout_activities (
  workout_id uuid PRIMARY KEY REFERENCES public.workouts (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  sport_key text NOT NULL CHECK (sport_key ~ '^[a-z0-9_]{1,40}$'),
  sport_label text CHECK (char_length(sport_label) BETWEEN 1 AND 60),
  format text NOT NULL CHECK (format IN ('distance', 'wod', 'class', 'match', 'free')),
  entry text NOT NULL DEFAULT 'live' CHECK (entry IN ('live', 'manual')),
  -- Temps actif, pauses déduites.
  moving_seconds integer NOT NULL CHECK (moving_seconds BETWEEN 0 AND 86400),
  distance_m integer CHECK (distance_m BETWEEN 0 AND 1000000),
  -- Propre au format (tours, jeux, moments), versionné par `v`.
  details jsonb NOT NULL DEFAULT '{"v": 1}'::jsonb
    CHECK (jsonb_typeof(details) = 'object' AND octet_length(details::text) <= 65536),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workout_activities_user_id_idx
  ON public.workout_activities (user_id);
