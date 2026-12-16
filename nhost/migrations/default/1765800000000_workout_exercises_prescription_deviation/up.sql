-- Écarts athlète vs séance prescrite par le coach (le modèle coach n'est jamais touché).
ALTER TABLE public.workout_exercises
  ADD COLUMN IF NOT EXISTS prescribed_exercise_id UUID REFERENCES public.exercises(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deviation_reason TEXT CHECK (deviation_reason IN
    ('douleur', 'materiel', 'trop_facile', 'trop_dur', 'autre')),
  ADD COLUMN IF NOT EXISTS skipped BOOLEAN NOT NULL DEFAULT false;
