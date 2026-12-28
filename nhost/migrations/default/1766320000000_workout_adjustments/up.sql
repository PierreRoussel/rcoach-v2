-- Séances ajustées à la forme du jour (allégée ou douce). Table à part : `workouts` est lisible
-- par les amis et le coach, ce marqueur ne l'est que par l'athlète. Ni raison, ni ressenti.
-- Additif : les anciennes apps ignorent la table.
CREATE TABLE IF NOT EXISTS public.workout_adjustments (
  workout_id uuid PRIMARY KEY REFERENCES public.workouts (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  level text NOT NULL CHECK (level IN ('light', 'easy')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS workout_adjustments_user_id_idx
  ON public.workout_adjustments (user_id);
