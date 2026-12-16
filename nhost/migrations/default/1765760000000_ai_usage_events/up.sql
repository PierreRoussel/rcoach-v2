-- Saisie de repas assistée IA : usage des fonctions IA (quota par feature).
-- Ne contient jamais le texte ni l'image analysés. Insert par les fonctions (admin) uniquement.
CREATE TABLE IF NOT EXISTS public.ai_usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  feature TEXT NOT NULL CHECK (feature IN ('meal_text', 'label')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_usage_events_user_feature_created_idx
  ON public.ai_usage_events (user_id, feature, created_at DESC);
