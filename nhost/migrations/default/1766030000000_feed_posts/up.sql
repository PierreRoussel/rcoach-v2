-- Fil Social : une séance n'apparaît dans le fil que si son auteur la publie
-- (action manuelle depuis le récap de fin de séance). Additif uniquement :
-- aucune table, colonne ou permission existante n'est modifiée.

-- Photos de publication : même modèle que les avatars (lecture par identifiant de fichier).
INSERT INTO storage.buckets (id, max_upload_file_size, cache_control)
VALUES ('feed-photos', 5242880, 'public, max-age=604800')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.feed_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  workout_id uuid NOT NULL REFERENCES public.workouts(id) ON DELETE CASCADE,
  format text NOT NULL DEFAULT 'gauges',
  caption text NOT NULL DEFAULT '',
  photo_file_id uuid,
  -- Chiffres figés à la publication (titre, durée, tonnage, charge, record, timeline) :
  -- le fil n'a pas besoin de lire les séries de l'auteur.
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feed_posts_format_valid CHECK (format IN ('photo', 'gauges')),
  CONSTRAINT feed_posts_caption_length CHECK (char_length(caption) <= 140),
  CONSTRAINT feed_posts_photo_required CHECK (format <> 'photo' OR photo_file_id IS NOT NULL),
  CONSTRAINT feed_posts_workout_key UNIQUE (workout_id)
);

CREATE INDEX IF NOT EXISTS feed_posts_user_created_idx
  ON public.feed_posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS feed_posts_created_idx
  ON public.feed_posts (created_at DESC);
