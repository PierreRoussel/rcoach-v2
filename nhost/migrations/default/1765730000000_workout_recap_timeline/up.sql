-- Récap de fin de séance : horodatage des séries et FC minute par minute.
-- completed_at reste null pour les anciennes séances (repli côté client).
ALTER TABLE public.sets ADD COLUMN IF NOT EXISTS completed_at timestamptz NULL;

CREATE TABLE IF NOT EXISTS public.workout_heart_rate (
  workout_id uuid PRIMARY KEY REFERENCES public.workouts (id) ON DELETE CASCADE,
  per_minute integer[] NOT NULL DEFAULT '{}',
  zone_minutes integer[] NOT NULL DEFAULT '{0,0,0,0,0}',
  avg_bpm integer NULL,
  max_bpm integer NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workout_heart_rate_zone_minutes_len CHECK (cardinality(zone_minutes) = 5)
);
