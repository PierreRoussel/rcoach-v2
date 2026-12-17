-- Fil Social : messages qu'un coach publie pour ses athlètes actifs.
-- Additif uniquement : aucune table, colonne ou permission existante n'est modifiée.
CREATE TABLE IF NOT EXISTS public.coach_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coach_posts_body_length CHECK (char_length(btrim(body)) BETWEEN 1 AND 500)
);

CREATE INDEX IF NOT EXISTS coach_posts_coach_created_idx
  ON public.coach_posts (coach_id, created_at DESC);
