-- P1-08 : FC max de référence figée au moment de la séance (l'Effort historique
-- ne change plus quand l'utilisateur modifie sa FC max).
ALTER TABLE public.workout_heart_rate
  ADD COLUMN IF NOT EXISTS reference_max_bpm integer
    CHECK (reference_max_bpm IS NULL OR reference_max_bpm BETWEEN 100 AND 240);
