DROP FUNCTION IF EXISTS public.reserve_ai_meal_photo(uuid, timestamptz, integer, integer, bigint, bigint);

-- Avant de restaurer la contrainte : elle n'accepte pas 'meal_photo'.
DELETE FROM public.ai_usage_events WHERE feature = 'meal_photo';

DROP INDEX IF EXISTS public.ai_usage_events_feature_created_idx;

ALTER TABLE public.ai_usage_events
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS model,
  DROP COLUMN IF EXISTS input_tokens,
  DROP COLUMN IF EXISTS output_tokens,
  DROP COLUMN IF EXISTS latency_ms,
  DROP COLUMN IF EXISTS cost_micro_usd;

ALTER TABLE public.ai_usage_events
  DROP CONSTRAINT IF EXISTS ai_usage_events_feature_check;
ALTER TABLE public.ai_usage_events
  ADD CONSTRAINT ai_usage_events_feature_check
    CHECK (feature IN ('meal_text', 'label'));

-- Aliments ajoutés, sauf ceux déjà utilisés dans un journal (clé étrangère).
DELETE FROM public.foods f
WHERE f.source = 'rcoach'
  AND f.catalog_slug IN ('avocat', 'huile-olive', 'baguette', 'comte', 'orange', 'champignon-cuit')
  AND NOT EXISTS (
    SELECT 1 FROM public.meal_log_entries mle WHERE mle.food_id = f.id
  );
